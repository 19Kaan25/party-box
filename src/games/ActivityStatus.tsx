import { HelpCircle, type LucideIcon } from 'lucide-react';
import { STEPS, stepIndex, type Role, type Stage } from './activityGuide';
import { TEAM_INFO } from './activityUi';
import { TeamToken } from './ActivityBoard';

interface TypeInfo { label: string; Icon: LucideIcon; band: string; bar: string }

const ROLE_CHIP: Record<Role, { text: string; cls: string }> = {
    actor: { text: 'Du bist dran', cls: 'bg-orange-500 text-slate-950' },
    guesser: { text: 'Du rätst', cls: 'bg-white text-slate-900' },
    racer: { text: 'Alle raten', cls: 'bg-white text-slate-900' },
    watcher: { text: 'Aufpasser', cls: 'bg-slate-700 text-white' },
    idle: { text: 'Du hast Pause', cls: 'bg-slate-700 text-white' },
    spectator: { text: 'Zuschauer', cls: 'bg-slate-700 text-white' },
};

/** Immer oben: eigene Rolle, was gerade passiert, was zu tun ist und welcher Schritt läuft. */
export function StatusBand({ guide, role, stage, type, open, onHelp }: {
    guide: { title: string; hint: string }; role: Role; stage: Stage; type: TypeInfo; open: boolean; onHelp: () => void;
}) {
    const current = stepIndex(stage);
    const chip = ROLE_CHIP[role];
    return (
        <section aria-label="Was passiert gerade?">
            {/* Rechts daneben sitzt der feste Menü-Knopf der App. */}
            <div className="flex h-10 items-center gap-1.5 whitespace-nowrap pr-32 text-sm font-bold">
                {stage !== 'REVEAL' && <span className={`shrink-0 rounded-full px-2.5 py-1 ${chip.cls}`}>{chip.text}</span>}
                {open && <span className="shrink-0 rounded-full border border-white/50 px-2 py-1">Offene Runde</span>}
            </div>
            <div className={`mt-2 rounded-3xl p-4 text-white shadow-xl ${type.band}`}>
                <div className="flex items-start gap-3">
                    <span className="flex shrink-0 flex-col items-center gap-1 text-xs font-bold">
                        <type.Icon size={34} aria-hidden /> {type.label}
                    </span>
                    <div className="min-w-0 flex-1" aria-live="polite">
                        <h2 className="text-xl font-black leading-tight text-balance break-words">{guide.title}</h2>
                        <p className="mt-1 text-sm leading-snug text-white/90">{guide.hint}</p>
                    </div>
                    <button onClick={onHelp} aria-label="Hilfe und Regeln" className="-mr-1.5 -mt-1.5 flex size-11 shrink-0 items-center justify-center rounded-full bg-black/20 hover:bg-black/35">
                        <HelpCircle size={24} />
                    </button>
                </div>
                <ol className="mt-3 grid grid-cols-4 gap-1.5 text-xs" aria-label="Ablauf eines Zugs">
                    {STEPS.map((step, i) => (
                        <li key={step} aria-current={i === current ? 'step' : undefined} className={i === current ? 'font-black' : 'text-white/75'}>
                            <span className={`mb-1 block h-1.5 rounded-full ${i <= current ? 'bg-white' : 'bg-white/25'}`} />
                            {step}
                        </li>
                    ))}
                </ol>
            </div>
        </section>
    );
}

/** Schmaler Teamstand: wer liegt wo, wer ist dran. Das ganze Brett ist während der Runde eingeklappt. */
export function TeamStrip({ order, positions, goal, activeTeam, nameOf, letterOf }: {
    order: string[]; positions: Record<string, number>; goal: number; activeTeam: string;
    nameOf: (team: string) => string; letterOf?: (team: string) => string;
}) {
    const info = TEAM_INFO as Record<string, { bg: string }>;
    return (
        <ul className="grid gap-2" style={{ gridTemplateColumns: `repeat(${order.length}, minmax(0, 1fr))` }} aria-label={`Teamstand, Ziel ist Feld ${goal}`}>
            {order.map((team) => {
                const pos = positions[team] || 0;
                return (
                    <li key={team} className={`rounded-xl px-2 py-1.5 ${team === activeTeam ? 'bg-slate-700 ring-2 ring-white/70' : 'bg-slate-800'}`}>
                        <span className="flex items-center gap-1.5 text-xs font-bold">
                            <TeamToken team={team} size={14} letter={letterOf?.(team)} />
                            <span className="truncate">{nameOf(team)}</span>
                            <span className="ml-auto shrink-0 tabular-nums text-slate-300">{pos >= goal ? 'Ziel' : `${pos}/${goal}`}</span>
                        </span>
                        <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-slate-950/60">
                            <span className={`block h-full rounded-full ${info[team]?.bg}`} style={{ width: `${Math.min(100, (pos / goal) * 100)}%` }} />
                        </span>
                    </li>
                );
            })}
        </ul>
    );
}

export function TimerBar({ remainingMs, totalMs, countdown, paused, bar, big }: {
    remainingMs: number; totalMs: number; countdown: number; paused: boolean; bar: string;
    /** Groß für alle, die weder Karte noch Zeichnung vor sich haben. */
    big: boolean;
}) {
    const seconds = Math.ceil(remainingMs / 1000);
    const urgent = !paused && !countdown && seconds <= 10;
    return (
        <div role="timer" aria-label={countdown ? `Start in ${countdown}` : `Noch ${seconds} Sekunden`} className={`flex items-center ${big ? 'flex-col gap-4 py-8' : 'gap-3'}`}>
            <span className={`shrink-0 font-black tabular-nums ${big ? 'text-9xl leading-none' : 'w-14 text-right text-3xl'} ${urgent ? 'text-red-400 motion-safe:animate-pulse' : paused ? 'text-slate-400' : ''}`}>
                {countdown || seconds}
            </span>
            <span className={`h-3 overflow-hidden rounded-full bg-slate-950/60 ${big ? 'w-full' : 'flex-1'}`}>
                <span
                    className={`block h-full rounded-full motion-safe:transition-[width] motion-safe:duration-300 motion-safe:ease-linear ${urgent ? 'bg-red-500' : paused ? 'bg-slate-500' : bar}`}
                    style={{ width: `${countdown ? 100 : (remainingMs / totalMs) * 100}%` }}
                />
            </span>
            {paused && <span className="shrink-0 text-sm font-bold text-slate-300">Pause</span>}
        </div>
    );
}
