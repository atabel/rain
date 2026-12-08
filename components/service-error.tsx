import Card from './card';
import {Stack} from './flex';
import Title from './title';
import {AemetError, type AemetErrorReason} from '@/lib/api';
import Link from 'next/link';

const MESSAGES: Record<AemetErrorReason, {title: string; message: string}> = {
    'not-found': {
        title: 'Datos no encontrados',
        message: 'No hay datos disponibles para esta estación meteorológica.',
    },
    'expired-key': {
        title: 'La clave de AEMET ha caducado',
        message:
            'Estamos renovando el acceso a los datos de AEMET. Las claves duran 3 meses, así que esto puede volver a pasar. Inténtalo de nuevo en unos días.',
    },
    forbidden: {
        title: 'AEMET ha bloqueado el acceso',
        message:
            'La clave con la que accedemos a AEMET ya no tiene permiso. Estamos trabajando en ello; inténtalo de nuevo más tarde.',
    },
    'rate-limited': {
        title: 'Demasiadas peticiones a AEMET',
        message: 'AEMET está limitando las consultas. Espera un minuto y vuelve a intentarlo.',
    },
    unavailable: {
        title: 'No se han podido cargar los datos',
        message: 'AEMET no responde en este momento. Inténtalo de nuevo en unos minutos.',
    },
};

const getMessage = (error: unknown) => {
    const reason = error instanceof AemetError ? error.reason : 'unavailable';
    return MESSAGES[reason];
};

type Props = {
    error: unknown;
};

export const ServiceError = ({error}: Props) => {
    const {title, message} = getMessage(error);
    return (
        <Stack gap={16}>
            <h2 style={{textAlign: 'center'}}>{title}</h2>
            <p style={{textAlign: 'center'}}>{message}</p>
            <p style={{textAlign: 'center'}}>
                <Link href="/">Volver a la lista</Link>
            </p>
        </Stack>
    );
};

export const ServiceErrorPage = ({error}: Props) => {
    const {title, message} = getMessage(error);
    return (
        <main style={{padding: '24px 16px', maxWidth: 1024, margin: '0 auto'}}>
            <Stack gap={24}>
                <Title>{title}</Title>
                <p style={{textAlign: 'center'}}>{message}</p>
                <p style={{textAlign: 'center'}}>
                    <Link href="/">Volver a la lista</Link>
                </p>
            </Stack>
        </main>
    );
};

export const ServiceErrorCard = ({error, title}: Props & {title: string}) => {
    const {message} = getMessage(error);
    return <Card title={title}>{message}</Card>;
};
