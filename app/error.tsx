'use client';
import * as React from 'react';
import {Stack} from '@/components/flex';
import Title from '@/components/title';
import {useRouter} from 'next/navigation';

const GlobalError = ({error: _error, reset}: {error: Error & {digest?: string}; reset: () => void}) => {
    const router = useRouter();

    return (
        <main style={{padding: '24px 16px', maxWidth: 1024, margin: '0 auto'}}>
            <Stack gap={24}>
                <Title>Algo ha ido mal 😢</Title>
                <p style={{textAlign: 'center'}}>Ha habido un problema intentando cargar los datos</p>
                <p style={{textAlign: 'center'}}>
                    <button
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 8,
                            border: `1px solid #ccc`,
                            borderRadius: 8,
                            margin: 0,
                            padding: '8px 16px',
                            width: 'auto',
                            overflow: 'visible',
                            background: 'transparent',
                            color: 'inherit',
                            font: 'inherit',
                            lineHeight: 'normal',
                            WebkitFontSmoothing: 'inherit',
                            WebkitAppearance: 'none',
                            appearance: 'none',
                            cursor: 'pointer',
                        }}
                        onClick={() => {
                            router.refresh();
                            React.startTransition(() => {
                                reset();
                            });
                        }}
                    >
                        Volver a intentar
                    </button>
                </p>
            </Stack>
        </main>
    );
};

export default GlobalError;
