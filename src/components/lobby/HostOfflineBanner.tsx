import { useEffect, useState } from 'react';
import { Crown } from 'lucide-react';
import type { LobbyView } from '../../lib/legacyPatch';

/** Ein kurz gesperrtes Handy gilt auch als offline. Passt zur 30-s-Sperre in claim_host. */
const WAIT_MS = 30_000;

interface Props {
    lobby: LobbyView | null | undefined;
    userId: string;
    onlineIds: Set<string>;
    onClaim: () => void;
}

/** Host länger offline: Jeder andere darf die Partyleitung übernehmen, in der Lobby und in jedem Spiel. */
export default function HostOfflineBanner({ lobby, userId, onlineIds, onClaim }: Props) {
    const hostId = lobby?.hostId ?? '';
    // Fehlt das eigene Handy in der Liste, ist sie (noch) nicht geladen und sagt nichts über den Host.
    const missing = hostId && hostId !== userId && onlineIds.has(userId) && !onlineIds.has(hostId) ? hostId : '';
    const [overdue, setOverdue] = useState('');

    useEffect(() => {
        if (!missing) return undefined;
        const timer = setTimeout(() => setOverdue(missing), WAIT_MS);
        return () => {
            clearTimeout(timer);
            setOverdue('');
        };
    }, [missing]);

    if (!missing || overdue !== missing) return null;
    const name = lobby?.players.find((p) => p.id === hostId)?.name || 'Der Partyleiter';

    return (
        <div role="status" className="fixed bottom-4 left-4 right-4 sm:left-1/2 sm:right-auto sm:w-96 sm:-translate-x-1/2 z-[85] bg-slate-800 border border-amber-500/40 rounded-2xl p-4 shadow-2xl">
            <p className="font-bold text-white [overflow-wrap:anywhere]">{name} ist nicht verbunden</p>
            <p className="text-xs text-slate-400 mt-0.5">Ohne Partyleitung geht manches nicht weiter.</p>
            <button
                type="button"
                onClick={onClaim}
                className="mt-3 w-full bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white font-bold py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2"
            >
                <Crown size={18} /> Partyleitung übernehmen
            </button>
        </div>
    );
}
