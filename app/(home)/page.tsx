import {getStations, type Station} from '@/lib/api';
import {ServiceError} from '@/components/service-error';
import StationsList from '../stations-list';
import {unstable_rethrow} from 'next/navigation';

// render on every request so a failure is never cached as an error page,
// but keep the per-fetch cache (next.revalidate) enabled
export const revalidate = 0;

const Home = async () => {
    let stations: Array<Station>;
    try {
        stations = await getStations();
    } catch (err) {
        unstable_rethrow(err);
        return <ServiceError error={err} />;
    }
    return <StationsList stations={stations} />;
};

export default Home;
