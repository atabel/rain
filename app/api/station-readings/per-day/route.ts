import {getReadingsByDay} from '@/lib/aemet';
import {aemetErrorResponse} from '@/lib/error-response';

export const GET = async (request: Request) => {
    const {searchParams} = new URL(request.url);
    const stationId = searchParams.get('stationId');
    const from = searchParams.get('from');
    const to = searchParams.get('to');
    if (!stationId) {
        return Response.json({error: 'Missing stationId'}, {status: 400});
    }
    if (!from) {
        return Response.json({error: 'Missing from timestamp'}, {status: 400});
    }
    if (!to) {
        return Response.json({error: 'Missing to timestamp'}, {status: 400});
    }

    try {
        const readings = await getReadingsByDay(stationId, Number(from), Number(to));
        return Response.json({readings});
    } catch (err: any) {
        return aemetErrorResponse(err);
    }
};
