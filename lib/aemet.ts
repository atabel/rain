import {cacheLife, cacheTag} from 'next/cache';
import {stationsWithoutData} from './stations-without-data';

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
    } catch {
        console.error('[AEMET] Invalid json', url, text.slice(0, 300));
        throw new AemetError(res.status, 'AEMET ha devuelto una respuesta no válida');
    }
};

// AEMET returns a short-lived signed URL in `datos`, so per-fetch caching is not
// reliable. We bypass the fetch cache here and cache the final parsed result with
// `use cache` in each endpoint instead.
const apiCall = async <T>(path: string, retry: number = 0): Promise<T> => {
    const cacheBuster = String(Date.now());
    const url = addQueryParam(apiUrl(path), 'nocache', cacheBuster);
    console.log(`[AEMET] Call ${path}`);
    const res = await fetchJson<{estado: number; datos: string; descripcion?: string}>(url);

    if (res.estado !== 200 || !res.datos) {
        console.error(`[AEMET] Error response for ${path} (retry ${retry})`, res);
        throw new AemetError(res.estado, res.descripcion);
    }

    // `res.datos` is a signed URL: adding query params invalidates the signature
    // (AEMET answers 403). It is already unique per call, so no cache-buster is needed.
    const finalRes = await fetchJson<{estado?: number; descripcion?: string}>(res.datos);

    if (finalRes.estado && finalRes.estado !== 200) {
        if (finalRes.descripcion === 'datos expirados' && retry < 3) {
            console.warn(`[AEMET] Expired data ${path} (retry ${retry})`);
            return apiCall(path, retry + 1);
        } else {
            console.error(`[AEMET] Error datos response (retry ${retry}) for ${path}`, finalRes);
            throw new AemetError(finalRes.estado, finalRes.descripcion);
        }
    }

    return finalRes as T;
};

const parseLatitude = (latStr: string) => {
    const sign = latStr.slice(-1) === 'N' ? 1 : -1;
    const parts = latStr.slice(0, -1).match(/\d{2}/g);
    if (!parts) {
        throw new Error(`Invalid latitude: ${latStr}`);
    }
    const [deg, min, sec] = parts.map(Number);
    return sign * (deg + min / 60 + sec / 3600);
};

const parseLongitude = (lonStr: string) => {
    const sign = lonStr.slice(-1) === 'E' ? 1 : -1;
    const parts = lonStr.slice(0, -1).match(/\d{2}/g);
    if (!parts) {
        throw new Error(`Invalid longitude: ${lonStr}`);
    }
    const [deg, min, sec] = parts.map(Number);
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
        rain: typeof p_mes !== 'undefined' ? parseApiNum(p_mes) : null,
        stationId,
    });

// `use cache: remote` stores entries in the hosting provider's shared cache.
// Plain `use cache` is in-memory, so on serverless every instance can miss and
// call AEMET again until the API rate-limits us.
//
// AEMET errors lose their class and properties when thrown across a `use cache`
// boundary, so cached functions return a result object instead. The caller
// re-creates the `AemetError` outside the cache scope, where `lib/api` can still
// map it to a 404 or a service error message.
type CachedResult<T> = {ok: true; data: T} | {ok: false; status: number; description?: string};

const toFailure = (err: unknown): CachedResult<never> => ({
    ok: false,
    status: err instanceof AemetError ? err.status : 0,
    description: err instanceof Error ? err.message : undefined,
});

const stationTags = (kind: 'today' | 'daily' | 'monthly', stationId: string) => [
    `aemet:${kind}`,
    `aemet:station:${stationId}`,
];

const guard = async <T>(applyCache: () => void, run: () => Promise<T>): Promise<CachedResult<T>> => {
    let data: T;
    try {
        data = await run();
    } catch (err) {
        if (err instanceof AemetError && err.reason === 'not-found') {
            // a station with no data will stay empty for a while, so keep the
            // miss out of the hot path instead of calling AEMET on every request
            cacheLife({stale: 5 * 60, revalidate: 60 * 60, expire: 60 * 60 * 6});
        } else {
            // keep transient failures out of prerenders and replay them for a
            // moment, so they don't stick for the full data lifetime
            cacheLife({stale: 0, revalidate: 1, expire: 2});
        }
        return toFailure(err);
    }
    applyCache();
    return {ok: true, data};
};

const unwrap = <T>(result: CachedResult<T>): T => {
    if (!result.ok) {
        throw new AemetError(result.status, result.description);
    }
    return result.data;
};

const fetchStations = async (): Promise<CachedResult<Array<StationFromServer>>> => {
    'use cache: remote';
    return guard(
        () => {
            cacheLife('aemetStations');
            cacheTag('aemet:stations');
        },
        () =>
            apiCall<Array<StationFromServer>>('valores/climatologicos/inventarioestaciones/todasestaciones/')
    );
};

export const getStations = async (): Promise<Array<Station>> => {
    const stations = unwrap(await fetchStations());
    return stations.filter((station) => !stationsWithoutData.has(station.indicativo)).map(createStation);
};

const fetchTodayReadings = async (
    stationId: string
): Promise<CachedResult<Array<HourlyReadingFromServer>>> => {
    'use cache: remote';
    return guard(
        () => {
            cacheLife('aemetTodayReadings');
            cacheTag(...stationTags('today', stationId));
        },
        () => {
            // reading the clock inside the cache scope keeps the page cacheable
            // and lets the whole station route be prefetched
            const today = new Date();
            const startOfCurrentHour = new Date(
                today.getFullYear(),
                today.getMonth(),
                today.getDate(),
                today.getHours()
            ).getTime();
            return apiCall<Array<HourlyReadingFromServer>>(
                `observacion/convencional/datos/estacion/${stationId}?d=${startOfCurrentHour}`
            );
        }
    );
};

export const getTodayReadings = async (stationId: string): Promise<Array<Reading>> => {
    const readings = unwrap(await fetchTodayReadings(stationId));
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

const fetchLastDays = async (stationId: string): Promise<CachedResult<Array<Reading>>> => {
    'use cache: remote';
    return guard(
        () => {
            cacheLife('aemetLastDays');
            cacheTag(...stationTags('daily', stationId));
        },
        async () => {
            const url = LAST_DAYS_URL(stationId);
            console.log('[AEMET] Last days', url);
            const res = await fetch(url);

            if (!res.ok) {
                console.error('[AEMET] Last days error', url, res.status);
                throw new AemetError(res.status, 'Los datos de los últimos días no están disponibles');
            }

            const text = new TextDecoder('ISO-8859-15').decode(await res.arrayBuffer());
            return parseLastDays(text, stationId);
        }
    );
};

const fetchDailyReadings = async (
    stationId: string,
    startDate: string,
    endDate: string
): Promise<CachedResult<Array<DailyReadingFromServer>>> => {
    'use cache: remote';
    return guard(
        () => {
            cacheLife('aemetDailyReadings');
            cacheTag(...stationTags('daily', stationId));
        },
        () =>
            apiCall<Array<DailyReadingFromServer>>(
                `valores/climatologicos/diarios/datos/fechaini/${startDate}/fechafin/${endDate}/estacion/${stationId}/`
            )
    );
};

const getReadingsByDayFromApi = async (stationId: string, from: number, to: number) => {
    const startDate = getApiDateFromTs(from);
    const endDate = getApiDateFromTs(Math.min(to, Date.now()));
    const readings = unwrap(await fetchDailyReadings(stationId, startDate, endDate));

    return readings.map(createReadingFromDaily(stationId));
};

const ONE_WEEK = 7 * 24 * 60 * 60 * 1000;

const needsReadingsOlderThanOneWeek = (from: number) => {
    const today = new Date();
    const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const oneWeekAgo = startOfToday - ONE_WEEK;
    return from < oneWeekAgo;
};

const isNotFound = (err: unknown) => err instanceof AemetError && err.reason === 'not-found';

export const getReadingsByDay = async (
    stationId: string,
    from: number,
    to: number
): Promise<Array<Reading>> => {
    // this xml gives us the rain in the last 7 days
    let lastDays: Array<Reading> = [];
    try {
        lastDays = await fetchLastDays(stationId).then(unwrap);
    } catch (err) {
        // some climatological stations are not published on the aemet website,
        // so we fall back to the climatological api below
        if (!isNotFound(err)) {
            throw err;
        }
    }

    // the climatological api lags behind a few days, so we only use it for older
    // data, or when the website xml has no data for this station
    const apiReadings =
        needsReadingsOlderThanOneWeek(from) || lastDays.length === 0
            ? await getReadingsByDayFromApi(stationId, from, to)
            : [];

    const firstLastDay = lastDays[0];

    const historicalReadings = apiReadings.filter((reading) =>
        firstLastDay ? reading.time < firstLastDay.time : true
    );

    return [...historicalReadings, ...lastDays];
};

export type LastWeekReadings = {readings: Array<Reading>; todayTime: number};

const fetchLastWeekReadings = async (stationId: string): Promise<CachedResult<LastWeekReadings>> => {
    'use cache: remote';
    return guard(
        () => {
            cacheLife('aemetLastDays');
            cacheTag(...stationTags('daily', stationId));
        },
        async () => {
            const today = new Date();
            const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
            const readings = await getReadingsByDay(stationId, startOfToday - ONE_WEEK, startOfToday);
            return {readings, todayTime: today.getTime()};
        }
    );
};

export const getLastWeekReadings = async (stationId: string): Promise<LastWeekReadings> =>
    unwrap(await fetchLastWeekReadings(stationId));

const fetchMonthlyReadings = async (stationId: string): Promise<CachedResult<Array<Reading>>> => {
    'use cache: remote';
    return guard(
        () => {
            cacheLife('aemetMonthlyReadings');
            cacheTag(...stationTags('monthly', stationId));
        },
        async () => {
            const today = new Date();
            const currentYear = today.getUTCFullYear();
            const currentMonth = today.getUTCMonth() + 1;

            const readings = await apiCall<Array<MontlyReadingFromServer>>(
                `valores/climatologicos/mensualesanuales/datos/anioini/${
                    currentYear - 1
                }/aniofin/${currentYear}/estacion/${stationId}`
            );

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
        }
    );
};

export const getReadingsByMonth = async (stationId: string): Promise<Array<Reading>> =>
    unwrap(await fetchMonthlyReadings(stationId));
