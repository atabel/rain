// AemetError carries the http status and a reason we can map on the client.
// `Response.json` would serialize an Error as `{}`, so we build the body explicitly.
export const aemetErrorResponse = (err: any) => {
    const status = typeof err?.status === 'number' && err.status > 0 ? err.status : 500;

    console.error('[AEMET] api route error', status, err?.reason, err?.message);

    return Response.json(
        {
            error: {
                reason: err?.reason ?? 'unknown',
                description: err?.message ?? 'Unexpected error',
            },
        },
        {status}
    );
};
