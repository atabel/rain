// This file configures the initialization of Sentry on the server.
// The config you add here will be used whenever the server handles a request.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from '@sentry/nextjs';

Sentry.init({
    dsn: 'https://bb6981b8483fc7565eff030ff8e7e9ac@o4506167162241024.ingest.sentry.io/4506167164338176',

    // Adjust this value in production, or use tracesSampler for greater control
    tracesSampleRate: 1,

    // Setting this option to true will print useful information to the console while you're setting up Sentry.
    debug: false,

    // Serve the client-side tunnel used to circumvent ad-blockers
    integrations: [Sentry.serveTunnelIntegration()],
});
