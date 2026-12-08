import {getStations} from '@/lib/aemet';
import {aemetErrorResponse} from '@/lib/error-response';
import {io} from 'next/cache';

export const GET = async () => {
    // never bake the result into the build, the station list is still shared through `use cache`
    await io();
    try {
        const stations = await getStations();
        return Response.json({stations});
    } catch (err) {
        return aemetErrorResponse(err);
    }
};
