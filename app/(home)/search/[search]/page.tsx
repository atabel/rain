import {getStations, type Station} from '@/lib/api';
import {ServiceError} from '@/components/service-error';
import StationsList from '@/app/stations-list';
import {unstable_rethrow} from 'next/navigation';
import {Suspense} from 'react';

const SearchResults = async ({params}: {params: Promise<{search: string}>}) => {
    // awaiting params already suspends prerendering, the station list is shared through `use cache`
    const {search = ''} = await params;
    let stations: Array<Station>;
    try {
        stations = (await getStations()).filter(
            (station) =>
                station.name.toLowerCase().includes(search.trim().toLowerCase()) ||
                station.province.toLowerCase().includes(search.trim().toLowerCase())
        );
    } catch (err) {
        unstable_rethrow(err);
        return <ServiceError error={err} />;
    }
    return <StationsList stations={stations} />;
};

const SearchPage = ({params}: {params: Promise<{search: string}>}) => (
    <Suspense fallback={<p style={{textAlign: 'center'}}>Buscando estaciones…</p>}>
        <SearchResults params={params} />
    </Suspense>
);

export default SearchPage;
