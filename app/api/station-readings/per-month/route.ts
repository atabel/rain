import {getReadingsByMonth} from '@/lib/aemet';
import {aemetErrorResponse} from '@/lib/error-response';

export const GET = async (request: Request) => {
    const {searchParams} = new URL(request.url);
    const stationId = searchParams.get('stationId');
    if (!stationId) {
        return Response.json({error: 'Missing stationId'}, {status: 400});
    }

    try {
        const readings = await getReadingsByMonth(stationId);
        return Response.json({readings});
    } catch (err: any) {
        return aemetErrorResponse(err);
    }
};
