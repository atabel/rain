import {getStations, isNotFoundError} from '@/lib/api';
import {ServiceError} from '@/components/service-error';
import StationsList from '@/app/stations-list';

const SearchPage = async ({params}: {params: {search: string}}) => {
    const search = params.search ?? '';
    try {
        const stations = (await getStations()).filter(
            (station) =>
                station.name.toLowerCase().includes(search.trim().toLowerCase()) ||
                station.province.toLowerCase().includes(search.trim().toLowerCase())
        );
        return <StationsList stations={stations} />;
    } catch (err) {
        if (isNotFoundError(err)) {
            throw err;
        }
        return <ServiceError error={err} />;
    }
};

export default SearchPage;
