import {getStations} from '@/lib/api';
import {unstable_rethrow} from 'next/navigation';
import {io} from 'next/cache';

const SearchHeader = async ({params}: {params: Promise<{search: string}>}) => {
    const {search = ''} = await params;
    await io();
    let count: number | undefined;
    try {
        count = (await getStations()).filter(
            (station) =>
                station.name.toLowerCase().includes(search.trim().toLowerCase()) ||
                station.province.toLowerCase().includes(search.trim().toLowerCase())
        ).length;
    } catch (err) {
        unstable_rethrow(err);
    }
    return <>Estaciones{typeof count === 'number' ? ` (${count})` : ''}</>;
};

export default SearchHeader;
