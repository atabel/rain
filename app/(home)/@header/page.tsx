import {getStations} from '@/lib/api';
import {unstable_rethrow} from 'next/navigation';
import {io} from 'next/cache';

const Header = async () => {
    await io();
    let count: number | undefined;
    try {
        count = (await getStations()).length;
    } catch (err) {
        unstable_rethrow(err);
    }
    return <>Estaciones{typeof count === 'number' ? ` (${count})` : ''}</>;
};

export default Header;
