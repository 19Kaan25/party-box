import { useState, type ReactNode } from 'react';
import { EyeOff } from 'lucide-react';
import { WERWOLF_ROLES } from '../constants/gameData';
import type { Role } from './werwolfLogic';

const ROLES = WERWOLF_ROLES as Record<Role, { name: string; description: string }>;

/** Bei jeder Rolle dieselben Farben: Eine rote Karte sähe man vom Nachbarplatz aus. */
export function RoleFace({ role, children }: { role: Role; children?: ReactNode }) {
    return (
        <div className="space-y-3">
            <h3 className="font-display text-3xl font-extrabold text-white">{ROLES[role]?.name}</h3>
            <p className="text-lg leading-relaxed text-slate-200">{ROLES[role]?.description}</p>
            {children}
        </div>
    );
}

/** Rolle nur, solange der Finger draufliegt: Das Handy liegt sonst offen auf dem Tisch. */
export function HoldRoleCard({ label, role, children }: { label: string; role: Role; children?: ReactNode }) {
    const [held, setHeld] = useState(false);
    const hide = () => setHeld(false);
    return (
        <button
            type="button"
            // Offen liest das Vorleseprogramm den Inhalt vor, also die Rolle.
            aria-label={held ? undefined : `${label}, zum Ansehen gedrückt halten`}
            onPointerDown={() => setHeld(true)}
            onPointerUp={hide}
            onPointerLeave={hide}
            onPointerCancel={hide}
            onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setHeld(true); } }}
            onKeyUp={hide}
            onBlur={hide}
            onContextMenu={(e) => e.preventDefault()}
            className="flex min-h-80 w-full touch-none select-none flex-col items-center justify-center rounded-3xl border-2 border-slate-600 bg-slate-800 p-6 text-center [-webkit-touch-callout:none]"
        >
            {held ? <RoleFace role={role}>{children}</RoleFace> : (
                <>
                    <EyeOff size={40} className="mb-4 text-slate-400" />
                    <span className="text-2xl font-bold">{label}</span>
                    <span className="mt-1 text-lg text-slate-300">Zum Ansehen gedrückt halten</span>
                </>
            )}
        </button>
    );
}
