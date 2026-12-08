import type {NextConfig} from 'next';
import {withSentryConfig} from '@sentry/nextjs/config';
import {createVanillaExtractPlugin} from '@vanilla-extract/next-plugin';

const withVanillaExtract = createVanillaExtractPlugin({
    unstable_turbopack: {mode: 'auto'},
});

const nextConfig: NextConfig = {
    turbopack: {
        root: process.cwd(),
    },
    logging: {
        fetches: {
            fullUrl: true,
        },
    },
};

export default withSentryConfig(withVanillaExtract(nextConfig), {
    // For all available options, see:
    // https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/build/

    // Suppresses source map uploading logs during build
    silent: true,
    org: 'abel-toledano',
    project: 'pluviometros',

    // Upload a larger set of source maps for prettier stack traces (increases build time)
    widenClientFileUpload: true,

    // Tree-shake Sentry's debug logging from the bundle
    bundleSizeOptimizations: {
        excludeDebugStatements: true,
    },
});
