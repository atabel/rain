import {unstable_cache} from 'next/cache';

export type Station = {
    id: string;
    name: string;
    province: string;
    lat: number;
    lon: number;
    alt: number;
};

export type Reading = {
    time: number;
    rain: number | null;
    stationId: string;
};

export type AemetErrorReason = 'not-found' | 'expired-key' | 'forbidden' | 'rate-limited' | 'unavailable';

const STATUS_TO_REASON: Record<number, AemetErrorReason> = {
    404: 'not-found',
    401: 'expired-key',
    403: 'forbidden',
    429: 'rate-limited',
};

export class AemetError extends Error {
    status: number;
    reason: AemetErrorReason;

    constructor(status: number, description?: string) {
        super(description || 'AEMET is not available');
        this.name = 'AemetError';
        this.status = status;
        this.reason = STATUS_TO_REASON[status] ?? 'unavailable';
    }
}

const API_KEY = String(process.env.AEMET_API_KEY);

const API_URL = 'https://opendata.aemet.es/opendata/api/';

const addQueryParam = (path: string, name: string, value: string) => {
    const [pathWithoutQuery, query] = path.split('?');
    const searchParams = new URLSearchParams(query);
    searchParams.set(name, value);
    return `${pathWithoutQuery}?${searchParams.toString()}`;
};

const apiUrl = (path: string) => {
    const url = new URL(`${API_URL}${path}`);
    url.searchParams.set('api_key', API_KEY);
    return url.toString();
};

const fetchJson = async <T>(url: string): Promise<T> => {
    let res: Response;
    try {
        res = await fetch(url, {cache: 'no-store'});
    } catch (err) {
        console.error('[AEMET] Network error', url, err);
        throw new AemetError(0, 'No se ha podido conectar con AEMET');
    }
    const decoder = new TextDecoder('ISO-8859-15');
    const text = decoder.decode(await res.arrayBuffer());
    try {
        return JSON.parse(text) as T;
    } catch (err) {
        console.error('[AEMET] Invalid json', url, text.slice(0, 300));
        throw new AemetError(res.status, 'AEMET ha devuelto una respuesta no válida');
    }
};

// AEMET returns a short-lived signed URL in `datos`, so per-fetch caching is not
// reliable. We bypass the fetch cache here and cache the final parsed result with
// `unstable_cache` in each endpoint instead.
const apiCall = async <T>(path: string, retry: number = 0): Promise<T> => {
    const cacheBuster = String(Date.now());
    const url = addQueryParam(apiUrl(path), 'nocache', cacheBuster);
    console.log(`[AEMET] Call ${path}`);
    const res = await fetchJson<{estado: number; datos: string; descripcion?: string}>(url);

    if (res.estado !== 200 || !res.datos) {
        console.error(`[AEMET] Error response for ${path} (retry ${retry})`, res);
        throw new AemetError(res.estado, res.descripcion);
    }

    const datosUrl = addQueryParam(res.datos, 'nocache', cacheBuster);

    const finalRes = await fetchJson<{estado?: number; descripcion?: string}>(datosUrl);

    if (finalRes.estado && finalRes.estado !== 200) {
        if (finalRes.descripcion === 'datos expirados' && retry < 3) {
            console.warn(`[AEMET] Expired data ${path} ${datosUrl} (retry ${retry})`);
            return apiCall(path, retry + 1);
        } else {
            console.error(`[AEMET] Error datos response (retry ${retry}) for ${path} ${datosUrl}`, finalRes);
            throw new AemetError(finalRes.estado, finalRes.descripcion);
        }
    }

    return finalRes as T;
};

const parseLatitude = (latStr: string) => {
    const sign = latStr.slice(-1) === 'N' ? 1 : -1;
    const [deg, min, sec] = latStr.slice(0, -1).match(/\d{2}/g)?.map(Number) as [number, number, number];
    return sign * (deg + min / 60 + sec / 3600);
};

const parseLongitude = (lonStr: string) => {
    const sign = lonStr.slice(-1) === 'E' ? 1 : -1;
    const [deg, min, sec] = lonStr.slice(0, -1).match(/\d{2}/g)?.map(Number) as [number, number, number];
    return sign * (deg + min / 60 + sec / 3600);
};

type StationFromServer = {
    indicativo: string;
    nombre: string;
    latitud: string;
    longitud: string;
    altitud: string;
    provincia: string;
};

type HourlyReadingFromServer = {
    fint: string;
    prec: string;
};

type DailyReadingFromServer = {
    prec: string;
    fecha: string;
};

type MontlyReadingFromServer = {
    p_mes: string;
    fecha: string;
};

const parseApiNum = (num: string) => {
    const parsed = num ? Number(num.replace(',', '.')) : 0;
    if (Number.isNaN(parsed)) {
        return 0;
    }
    return parsed;
};

const createStation = ({
    indicativo,
    nombre,
    latitud,
    longitud,
    provincia,
    altitud,
}: StationFromServer): Station => ({
    id: indicativo,
    name: nombre
        .toLowerCase()
        .replace(/(^|\s)\S/g, (l) => l.toUpperCase())
        .trim(),
    lat: parseLatitude(latitud),
    lon: parseLongitude(longitud),
    alt: parseApiNum(altitud),
    province: provincia,
});

const createReading =
    (stationId: string) =>
    ({fint, prec}: HourlyReadingFromServer): Reading => ({
        time: new Date(fint).getTime(),
        rain: Number(prec || 0),
        stationId,
    });

const createReadingFromDaily =
    (stationId: string) =>
    ({fecha, prec}: DailyReadingFromServer): Reading => ({
        time: new Date(fecha).getTime(),
        rain: parseApiNum(prec),
        stationId,
    });

const createReadingFromMontly =
    (stationId: string) =>
    ({fecha, p_mes}: MontlyReadingFromServer): Reading => ({
        time: new Date(fecha).getTime(),
        rain: typeof p_mes !== undefined ? parseApiNum(p_mes) : null,
        stationId,
    });

const fetchStations = unstable_cache(
    () => apiCall<Array<StationFromServer>>('valores/climatologicos/inventarioestaciones/todasestaciones/'),
    ['aemet', 'stations'],
    {
        revalidate: 60 * 60 * 24, // 24 hours
    }
);

export const getStations = (): Promise<Array<Station>> =>
    fetchStations().then((stations) => stations.map(createStation));

const fetchTodayReadings = unstable_cache(
    (stationId: string, startOfCurrentHour: number) =>
        apiCall<Array<HourlyReadingFromServer>>(
            `observacion/convencional/datos/estacion/${stationId}?d=${startOfCurrentHour}`
        ),
    ['aemet', 'today-readings'],
    {
        revalidate: 10 * 60, // 10 minutes
    }
);

export const getTodayReadings = async (stationId: string): Promise<Array<Reading>> => {
    // using this startOfCurrentHour as url param to invalidate cache and get fresh data
    const today = new Date();
    const startOfCurrentHour = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate(),
        today.getHours()
    ).getTime();
    const readings = await fetchTodayReadings(stationId, startOfCurrentHour);
    return readings.map(createReading(stationId));
};

const twoDigits = (num: number): string => String(num).padStart(2, '0');
const getApiDateFromTs = (ts: number) => {
    const date = new Date(ts);
    const year = date.getUTCFullYear();
    const month = twoDigits(date.getUTCMonth() + 1);
    const day = twoDigits(date.getUTCDate());
    const hour = twoDigits(date.getUTCHours());
    const min = twoDigits(date.getUTCMinutes());
    const sec = twoDigits(date.getUTCSeconds());
    return `${year}-${month}-${day}T${hour}:${min}:${sec}UTC`;
};

// the old csv endpoint (ultimosdatos_XXXX_resumenes-diarios-anteriores.csv) stopped
// returning csv and now serves the html page of the station. This is the xml endpoint
// the aemet website itself uses to render the "last days" table: the same data, no lag.
const LAST_DAYS_URL = (stationId: string) =>
    `https://www.aemet.es/es/api-eltiempo/udat/tablas-graficas/diario/9/${encodeURIComponent(stationId)}`;

const PERIOD_REGEX = /<periodo[^>]*local="([^"]+)"[^>]*>([\s\S]*?)<\/periodo>/g;

const parseLastDays = (xml: string, stationId: string): Array<Reading> => {
    const readings: Array<Reading> = [];
    const periodRegex = new RegExp(PERIOD_REGEX);
    let match: RegExpExecArray | null;
    while ((match = periodRegex.exec(xml))) {
        const localDate = match[1];
        const periodXml = match[2];
        const rain = /<pre_0024>([^<]*)<\/pre_0024>/.exec(periodXml)?.[1];
        readings.push({
            // aemet uses local dates, the rest of the app works with utc midnights
            time: new Date(localDate.slice(0, 10)).getTime(),
            rain: parseApiNum(rain ?? ''),
            stationId,
        });
    }
    return readings.sort((a, b) => a.time - b.time);
};

const getLastDays = async (stationId: string): Promise<Array<Reading>> => {
    const url = LAST_DAYS_URL(stationId);
    console.log('[AEMET] Last days', url);
    const res = await fetch(url, {
        next: {
            revalidate: 10 * 60, // 10 minutes
        },
    });

    if (!res.ok) {
        console.error('[AEMET] Last days error', url, res.status);
        throw new AemetError(res.status, 'Los datos de los últimos días no están disponibles');
    }

    const text = new TextDecoder('ISO-8859-15').decode(await res.arrayBuffer());
    return parseLastDays(text, stationId);
};

const fetchDailyReadings = unstable_cache(
    (stationId: string, startDate: string, endDate: string) =>
        apiCall<Array<DailyReadingFromServer>>(
            `valores/climatologicos/diarios/datos/fechaini/${startDate}/fechafin/${endDate}/estacion/${stationId}/`
        ),
    ['aemet', 'daily-readings'],
    {
        revalidate: 60 * 60, // 1 hour
    }
);

const getReadingsByDayFromApi = async (stationId: string, from: number, to: number) => {
    const startDate = getApiDateFromTs(from);
    const endDate = getApiDateFromTs(Math.min(to, Date.now()));
    const readings = await fetchDailyReadings(stationId, startDate, endDate);

    return readings.map(createReadingFromDaily(stationId));
};

const ONE_WEEK = 7 * 24 * 60 * 60 * 1000;

const needsReadingsOlderThanOneWeek = (from: number) => {
    const today = new Date();
    const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const oneWeekAgo = startOfToday - ONE_WEEK;
    return from < oneWeekAgo;
};

export const getReadingsByDay = async (
    stationId: string,
    from: number,
    to: number
): Promise<Array<Reading>> => {
    // this xml gives us the rain in the last 7 days
    const lastDaysPromise = getLastDays(stationId);
    // the climatological api lags behind a few days, so we only use it for older data
    const apiReadingsPromise = needsReadingsOlderThanOneWeek(from)
        ? getReadingsByDayFromApi(stationId, from, to)
        : Promise.resolve([]);

    const lastDays = await lastDaysPromise;
    const firstLastDay = lastDays[0];

    const historicalReadings = (await apiReadingsPromise).filter((reading) =>
        firstLastDay ? reading.time < firstLastDay.time : true
    );

    return [...historicalReadings, ...lastDays];
};

const fetchMonthlyReadings = unstable_cache(
    (stationId: string, currentYear: number) =>
        apiCall<Array<MontlyReadingFromServer>>(
            `valores/climatologicos/mensualesanuales/datos/anioini/${
                currentYear - 1
            }/aniofin/${currentYear}/estacion/${stationId}`
        ),
    ['aemet', 'monthly-readings'],
    {
        revalidate: 60 * 60 * 24, // 24 hours
    }
);

export const getReadingsByMonth = async (stationId: string): Promise<Array<Reading>> => {
    const today = new Date();
    const currentYear = today.getUTCFullYear();
    const currentMonth = today.getUTCMonth() + 1;

    const readings = await fetchMonthlyReadings(stationId, currentYear);

    return readings
        .filter((r) => {
            const [readingYear, readingMonth] = r.fecha.split('-');

            // aemet uses the month 13 to aggregate the data of the whole year
            if (readingMonth === '13') {
                return false;
            }

            if (Number(readingYear) === currentYear) {
                return Number(readingMonth) < currentMonth;
            } else {
                return Number(readingMonth) >= currentMonth;
            }
        })
        .map(createReadingFromMontly(stationId))
        .sort((a, b) => a.time - b.time);
};
