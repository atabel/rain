import {getStations, isNotFoundError} from '@/lib/api';
import {ServiceError} from '@/components/service-error';
import StationsList from '../stations-list';

// dynamic so a failed request never gets cached as an error page;
// the stations fetch itself is still cached for 24h
export const dynamic = 'force-dynamic';

const Home = async () => {
    try {
        const stations = await getStations();
        return <StationsList stations={stations} />;
    } catch (err) {
        if (isNotFoundError(err)) {
            throw err;
        }
        return <ServiceError error={err} />;
    }
};

export default Home;
