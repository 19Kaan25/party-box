import { useState, type ReactNode } from 'react';
import { EyeOff } from 'lucide-react';

/** Geheimes nur, solange der Finger draufliegt: Das Handy liegt sonst offen auf dem Tisch. */
export default function HoldCard({ label, onSeen, height = 'min-h-80', children }: {
    label: string; onSeen?: () => void; height?: string; children: ReactNode;
}) {
    const [held, setHeld] = useState(false);
    const show = () => { setHeld(true); onSeen?.(); };
    const hide = () => setHeld(false);
    return (
        <button
            type="button"
            // Offen liest das Vorleseprogramm den Inhalt vor, also die Rolle.
            aria-label={held ? undefined : `${label}, zum Ansehen gedrückt halten`}
            onPointerDown={show}
            onPointerUp={hide}
            onPointerLeave={hide}
            onPointerCancel={hide}
            onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); show(); } }}
            onKeyUp={hide}
            onBlur={hide}
            onContextMenu={(e) => e.preventDefault()}
            className={`flex ${height} w-full touch-none select-none flex-col items-center justify-center rounded-3xl border-2 border-slate-600 bg-slate-800 p-6 text-center [-webkit-touch-callout:none]`}
        >
            {held ? children : (
                <>
                    <EyeOff size={40} className="mb-4 text-slate-400" />
                    <span className="text-2xl font-bold">{label}</span>
                    <span className="mt-1 text-lg text-slate-300">Zum Ansehen gedrückt halten</span>
                </>
            )}
        </button>
    );
}
