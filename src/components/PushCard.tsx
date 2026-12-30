import { useState } from 'react';
import { Bell } from 'lucide-react';
import type { Push } from '../hooks/usePushNotifications';
import InstallSteps from './InstallSteps';
import { LINK, PRIMARY } from './ui';

const DISMISSED = 'push-card-dismissed';
/** localStorage kann werfen (Safari im privaten Modus). */
const readDismissed = () => { try { return localStorage.getItem(DISMISSED) === '1'; } catch { return false; } };

/**
 * Fragt nach Mitteilungen. Mit `once` nur bis zum ersten „Nicht jetzt“ (Freundesliste),
 * ohne zeigt sie im Profil immer den Stand.
 */
export default function PushCard({ push, once = false }: { push: Push; once?: boolean }) {
    const [dismissed, setDismissed] = useState(readDismissed);
    const { status } = push;
    if (status === 'unsupported' || (once && (dismissed || status === 'on' || status === 'blocked'))) return null;

    const dismiss = () => {
        setDismissed(true);
        try { localStorage.setItem(DISMISSED, '1'); } catch { /* dann eben nur für diese Sitzung */ }
    };

    if (status === 'on' || status === 'blocked') {
        return (
            <p className="flex items-start gap-2 text-slate-300">
                <Bell size={18} className={`mt-0.5 shrink-0 ${status === 'on' ? 'text-green-400' : 'text-slate-400'}`} />
                {status === 'on' ? 'Mitteilungen sind an.' : 'Mitteilungen sind blockiert. Erlaube sie in den Einstellungen deines Handys oder Browsers.'}
            </p>
        );
    }

    return (
        <section className="rounded-2xl bg-slate-900 p-4">
            <h3 className="flex items-center gap-2 font-bold"><Bell size={18} className="text-violet-300" /> Mitteilungen einschalten?</h3>
            <p className="mt-1 text-slate-300">
                {status === 'install'
                    ? 'Am iPhone geht das nur in der App vom Home-Bildschirm. Melde dich dort noch einmal an. So kommt sie dorthin:'
                    : 'Dann siehst du Einladungen auch, wenn die App zu ist.'}
            </p>
            {status === 'install' && <div className="mt-3"><InstallSteps ios /></div>}
            {push.saveFailed && <p role="alert" className="mt-2 text-sm text-red-300">Das hat nicht geklappt. Bitte versuche es erneut.</p>}
            <div className="mt-3 flex flex-wrap items-center gap-2">
                {status === 'ask' && <button type="button" onClick={push.enable} disabled={push.busy} className={PRIMARY}>Einschalten</button>}
                {once && <button type="button" onClick={dismiss} className={LINK}>{status === 'install' ? 'Verstanden' : 'Nicht jetzt'}</button>}
            </div>
        </section>
    );
}
