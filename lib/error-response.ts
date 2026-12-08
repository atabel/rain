import {AemetError} from './aemet';

// AemetError carries the http status and a reason we can map on the client.
// `Response.json` would serialize an Error as `{}`, so we build the body explicitly.
export const aemetErrorResponse = (err: unknown) => {
    const status = err instanceof AemetError && err.status > 0 ? err.status : 500;
    const reason = err instanceof AemetError ? err.reason : 'unknown';
    const description = err instanceof Error ? err.message : 'Unexpected error';

    console.error('[AEMET] api route error', status, reason, description);

    return Response.json({error: {reason, description}}, {status});
};
