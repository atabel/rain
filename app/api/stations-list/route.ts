import {getStations} from '@/lib/aemet';
import {aemetErrorResponse} from '@/lib/error-response';

// always call aemet through the fetch cache, never bake the result into the build
export const revalidate = 0;

export const GET = async () => {
    try {
        const stations = await getStations();
        return Response.json({stations});
    } catch (err) {
        return aemetErrorResponse(err);
    }
};
