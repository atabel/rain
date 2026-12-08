import {notFound} from 'next/navigation';
import * as aemet from './aemet';
import {AemetError} from './aemet';

export type Reading = aemet.Reading;
export type Station = aemet.Station;
export type AemetErrorReason = aemet.AemetErrorReason;
export type LastWeekReadings = aemet.LastWeekReadings;
export {AemetError};

const handleAemetError = (err: unknown) => {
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

export const getStations = async (): Promise<Array<aemet.Station>> => {
    try {
        const res = await aemet.getStations();
        return res;
    } catch (err) {
        return handleAemetError(err);
    }
};

export const getLastHours = async (stationId: string): Promise<Array<aemet.Reading>> => {
    try {
        return await aemet.getTodayReadings(stationId);
    } catch (err) {
        return handleAemetError(err);
    }
};

export const getLastWeek = async (stationId: string): Promise<aemet.LastWeekReadings> => {
    try {
        return await aemet.getLastWeekReadings(stationId);
    } catch (err) {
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
    } catch (err) {
        return handleAemetError(err);
    }
};

export const getPerMonth = async (stationId: string): Promise<Array<aemet.Reading>> => {
    try {
        return await aemet.getReadingsByMonth(stationId);
    } catch (err) {
        return handleAemetError(err);
    }
};
