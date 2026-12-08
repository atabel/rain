'use client';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useEffect, useRef} from 'react';

type Props = {
    href: string;
    className?: string;
    children: React.ReactNode;
};

// Prefetch the full route on intent instead of prefetching every station link
// on the page. With partial prefetching, a plain Link only fetches the shared
// App Shell, so the station would show its Suspense fallback while the
// params-specific content loads.
const PrefetchLink = ({href, className, children}: Props) => {
    const router = useRouter();
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const prefetch = () => {
        router.prefetch(href, {kind: 'full'});
    };

    const cancel = () => {
        if (timer.current !== null) {
            clearTimeout(timer.current);
            timer.current = null;
        }
    };

    const schedule = () => {
        cancel();
        // wait a moment so sweeping the mouse over the list doesn't prefetch
        // every station under the pointer
        timer.current = setTimeout(prefetch, 150);
    };

    useEffect(
        () => () => {
            if (timer.current !== null) {
                clearTimeout(timer.current);
            }
        },
        []
    );

    return (
        <Link
            href={href}
            className={className}
            onMouseEnter={schedule}
            onMouseLeave={cancel}
            onFocus={prefetch}
            onTouchStart={prefetch}
        >
            {children}
        </Link>
    );
};

export default PrefetchLink;
