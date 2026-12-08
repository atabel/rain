import {getStations, type Station} from '@/lib/api';
import {ServiceError} from '@/components/service-error';
import StationsList from '@/app/stations-list';
import {unstable_rethrow} from 'next/navigation';

const SearchPage = async ({params}: {params: Promise<{search: string}>}) => {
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

export default SearchPage;
