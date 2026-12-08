import {Stack} from '@/components/flex';
import Title from '@/components/title';
import {Suspense} from 'react';
import SearchField, {SearchFieldFallback} from '../search-field';

export default function RootLayout({
    children,
    header,
}: {
    children: React.ReactNode;
    header?: React.ReactNode;
}) {
    return (
        <main style={{padding: '24px 16px', maxWidth: 1024, margin: '0 auto'}}>
            <Stack gap={16}>
                <Title>
                    <Suspense fallback="Estaciones">{header ?? 'Estaciones'}</Suspense>
                </Title>
                <Suspense fallback={<SearchFieldFallback />}>
                    <SearchField />
                </Suspense>
                {children}
            </Stack>
        </main>
    );
}
