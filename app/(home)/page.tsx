import {getStations, type Station} from '@/lib/api';
import {ServiceError} from '@/components/service-error';
import StationsList from '../stations-list';
import {unstable_rethrow} from 'next/navigation';
import {io} from 'next/cache';
import {Suspense} from 'react';

// render on every request so a failure is never baked into the static shell,
// while the AEMET station list is still shared through `use cache`
const HomeStations = async () => {
    await io();
    let stations: Array<Station>;
    try {
        stations = await getStations();
    } catch (err) {
        unstable_rethrow(err);
        return <ServiceError error={err} />;
    }
    return <StationsList stations={stations} />;
};

const Home = () => (
    <Suspense fallback={<p style={{textAlign: 'center'}}>Cargando estaciones…</p>}>
        <HomeStations />
    </Suspense>
);

export default Home;
