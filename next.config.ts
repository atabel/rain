import type {NextConfig} from 'next';
import {withSentryConfig} from '@sentry/nextjs/config';
import {createVanillaExtractPlugin} from '@vanilla-extract/next-plugin';

const withVanillaExtract = createVanillaExtractPlugin({
    unstable_turbopack: {mode: 'auto'},
});

const nextConfig: NextConfig = {
    cacheComponents: true,
    partialPrefetching: true,
    cacheLife: {
        aemetStations: {
            stale: 5 * 60, // 5 minutes
            revalidate: 60 * 60 * 24, // 24 hours
            expire: 60 * 60 * 24 * 7, // 7 days
        },
        aemetTodayReadings: {
            stale: 5 * 60, // 5 minutes
            revalidate: 10 * 60, // 10 minutes
            expire: 60 * 60, // 1 hour
        },
        aemetDailyReadings: {
            stale: 5 * 60, // 5 minutes
            revalidate: 60 * 60, // 1 hour
            expire: 60 * 60 * 24, // 1 day
        },
        aemetLastDays: {
            stale: 5 * 60, // 5 minutes
            revalidate: 10 * 60, // 10 minutes
            expire: 60 * 60, // 1 hour
        },
        aemetMonthlyReadings: {
            stale: 5 * 60, // 5 minutes
            revalidate: 60 * 60 * 24, // 24 hours
            expire: 60 * 60 * 24 * 7, // 7 days
        },
    },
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
