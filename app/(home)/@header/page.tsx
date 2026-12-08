import {getStations} from '@/lib/api';

const Header = async () => {
    try {
        const stations = await getStations();
        return <>Estaciones ({stations.length})</>;
    } catch {
        return <>Estaciones</>;
    }
};

export default Header;
