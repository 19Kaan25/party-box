import { useEffect } from 'react';

/** Hält den Bildschirm an, solange `active`. Ohne Unterstützung im Browser passiert nichts. */
export function useWakeLock(active: boolean): void {
    useEffect(() => {
        if (!active || !navigator.wakeLock) return;
        let lock: WakeLockSentinel | null = null;
        let cancelled = false;
        // Der Browser gibt den Lock frei, sobald die Seite verdeckt ist: beim Zurückkommen neu holen.
        const request = () => {
            if (document.visibilityState !== 'visible') return;
            navigator.wakeLock.request('screen')
                .then((l) => { if (cancelled) l.release().catch(() => {}); else lock = l; })
                .catch(() => { /* z. B. Stromsparmodus */ });
        };
        request();
        document.addEventListener('visibilitychange', request);
        return () => {
            cancelled = true;
            document.removeEventListener('visibilitychange', request);
            lock?.release().catch(() => {});
        };
    }, [active]);
}
