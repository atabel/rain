import {notFound} from 'next/navigation';
import * as aemet from './aemet';
import {AemetError} from './aemet';

export type Reading = aemet.Reading;
export type Station = aemet.Station;
export type AemetErrorReason = aemet.AemetErrorReason;
export {AemetError};

const handleAemetError = (err: any) => {
    if (err instanceof AemetError) {
        console.error(`[AEMET] ${err.reason} (${err.status})`, err.message);
        if (err.reason === 'not-found') {
            notFound();
        }
    } else {
        console.error('handleAemetError', err);
    }
    throw err;
};

export const isNotFoundError = (err: unknown) =>
    typeof err === 'object' && err !== null && (err as {digest?: string}).digest === 'NEXT_NOT_FOUND';

export const getStations = async (): Promise<Array<aemet.Station>> => {
    try {
        const res = await aemet.getStations();
        return res;
    } catch (err: any) {
        return handleAemetError(err);
    }
};

export const getLastHours = async (stationId: string): Promise<Array<aemet.Reading>> => {
    try {
        return await aemet.getTodayReadings(stationId);
    } catch (err: any) {
        return handleAemetError(err);
    }
};

export const getPerDay = async (
    stationId: string,
    from: number,
    to: number
): Promise<Array<aemet.Reading>> => {
    try {
        return await aemet.getReadingsByDay(stationId, from, to);
    } catch (err: any) {
        return handleAemetError(err);
    }
};

export const getPerMonth = async (stationId: string): Promise<Array<aemet.Reading>> => {
    try {
        return await aemet.getReadingsByMonth(stationId);
    } catch (err: any) {
        return handleAemetError(err);
    }
};
