import { ChevronDown, HelpCircle, Users, type LucideIcon } from 'lucide-react';
import { countToZero, fieldLabel, STEPS, stepIndex, ZERO_MS, type Role, type Stage } from './activityGuide';
import { TEAM_INFO } from './activityUi';
import { TeamToken } from './ActivityBoard';
import { Modal } from './ActivityPanels';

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
export function StatusBand({ guide, role, stage, type, open, answerSeconds, showSteps, onHelp }: {
    guide: { title: string; hint: string }; role: Role; stage: Stage; type: TypeInfo; open: boolean; onHelp: () => void;
    /** Restzeit für „War es noch rechtzeitig?“, nur bei denen, die antworten dürfen. */
    answerSeconds: number | null;
    showSteps: boolean;
}) {
    const current = stepIndex(stage);
    const chip = ROLE_CHIP[role];
    return (
        <section aria-label="Was passiert gerade?">
            {/* Rechts daneben sitzt der feste Menü-Knopf der App. */}
            <div className="flex h-10 items-center gap-1.5 whitespace-nowrap pr-32 text-sm font-bold">
                {stage !== 'REVEAL' && <span className={`shrink-0 rounded-full px-2.5 py-1 ${chip.cls}`}>{chip.text}</span>}
                {/* Beim Zeichnen ist kein Platz für den Balken, dort steht nur die Marke. */}
                {open && !showSteps && <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-slate-900">Offene Runde</span>}
            </div>
            <div className={`mt-2 rounded-3xl p-4 text-white shadow-xl ${type.band} ${open ? 'ring-4 ring-white' : ''}`}>
                {open && showSteps && (
                    <p className="-mx-4 -mt-4 mb-3 flex flex-wrap items-center gap-x-2 rounded-t-3xl bg-white px-4 py-2 text-slate-900">
                        <Users size={24} aria-hidden /> <b className="text-xl font-black">Offene Runde</b>
                        <span className="text-sm font-bold">Alle Teams raten mit</span>
                    </p>
                )}
                <div className="flex items-start gap-3">
                    {answerSeconds === null ? (
                        <span className="flex shrink-0 flex-col items-center gap-1 text-xs font-bold">
                            <type.Icon size={34} aria-hidden /> {type.label}
                        </span>
                    ) : (
                        <span
                            role="timer"
                            aria-label={`Noch ${answerSeconds} Sekunden zum Antworten`}
                            className={`flex size-12 shrink-0 items-center justify-center rounded-full border-4 border-white text-2xl font-black tabular-nums ${answerSeconds <= 3 ? 'bg-red-600 motion-safe:animate-[activity-beat_1s_ease-in-out_infinite]' : 'bg-black/25'}`}
                        >
                            {answerSeconds}
                        </span>
                    )}
                    <div className="min-w-0 flex-1" aria-live="polite">
                        <h2 className="text-xl font-black leading-tight text-balance break-words">{guide.title}</h2>
                        <p className="mt-1 text-sm leading-snug text-white/90">{guide.hint}</p>
                    </div>
                    <button onClick={onHelp} aria-label="Hilfe und Regeln" className="-mr-1.5 -mt-1.5 flex size-11 shrink-0 items-center justify-center rounded-full bg-black/20 hover:bg-black/35">
                        <HelpCircle size={24} />
                    </button>
                </div>
                {showSteps && <ol className="mt-3 grid grid-cols-4 gap-1.5 text-xs" aria-label="Ablauf eines Zugs">
                    {STEPS.map((step, i) => (
                        <li key={step} aria-current={i === current ? 'step' : undefined} className={i === current ? 'font-black' : 'text-white/75'}>
                            <span className={`mb-1 block h-1.5 rounded-full ${i <= current ? 'bg-white' : 'bg-white/25'}`} />
                            {step}
                        </li>
                    ))}
                </ol>}
            </div>
        </section>
    );
}

/** Schmaler Teamstand: wer liegt wo, wer ist dran. Das ganze Brett ist während der Runde eingeklappt. */
export function TeamStrip({ order, positions, goal, activeTeam, myTeam, nameOf, letterOf, onOpen }: {
    order: string[]; positions: Record<string, number>; goal: number; activeTeam: string; myTeam: string | null;
    nameOf: (team: string) => string; letterOf?: (team: string) => string;
    /** Zeigt, wer in welchem Team ist. Fehlt zu dritt, dort ist jeder sein eigenes Team. */
    onOpen?: () => void;
}) {
    const info = TEAM_INFO as Record<string, { bg: string }>;
    return (
        <ul className="grid gap-2" style={{ gridTemplateColumns: `repeat(${order.length}, minmax(0, 1fr))` }} aria-label={`Teamstand, Ziel ist Feld ${goal}`}>
            {order.map((team) => {
                const pos = positions[team] || 0;
                const mine = team === myTeam;
                const content = (
                    <>
                        <span className="flex items-center gap-1 text-xs font-bold">
                            <TeamToken team={team} size={14} letter={letterOf?.(team)} />
                            <span className="truncate">{nameOf(team)}</span>
                            {mine && order.length === 2 && <span className="shrink-0">(dein Team)</span>}
                            {onOpen && !mine && <ChevronDown size={12} className="ml-auto shrink-0 text-slate-400" aria-hidden />}
                        </span>
                        <span className="flex items-center gap-1.5 text-xs">
                            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-950/60">
                                <span className={`block h-full rounded-full ${info[team]?.bg}`} style={{ width: `${Math.min(100, (pos / goal) * 100)}%` }} />
                            </span>
                            <span className="shrink-0 tabular-nums text-slate-300">{pos >= goal ? fieldLabel(pos, goal) : `${pos}/${goal}`}</span>
                        </span>
                        {/* Ab drei Teams ist neben dem Namen kein Platz. */}
                        {mine && order.length > 2 && <span className="block text-xs font-bold">{onOpen ? 'dein Team' : 'du'}</span>}
                    </>
                );
                const cls = `block h-full w-full rounded-xl px-2 py-1.5 text-left ${team === activeTeam ? 'bg-slate-700 ring-2 ring-white/70' : 'bg-slate-800'}`;
                return (
                    <li key={team}>
                        {onOpen
                            ? <button onClick={onOpen} aria-label={`Team ${nameOf(team)}, Feld ${pos} von ${goal}${mine ? ', dein Team' : ''}. Mitspieler anzeigen`} className={`${cls} min-h-11`}>{content}</button>
                            : <div className={cls}>{content}</div>}
                    </li>
                );
            })}
        </ul>
    );
}

/** Alle Teams mit ihren Mitspielern auf einen Blick. */
export function TeamsDialog({ order, teams, positions, goal, me, actor, players, isPresent, onClose }: {
    order: string[]; teams: Record<string, string[]>; positions: Record<string, number>; goal: number; me: string; actor: string;
    players: { id: string; name: string }[]; isPresent: (id: string) => boolean; onClose: () => void;
}) {
    const info = TEAM_INFO as Record<string, { label: string; ring: string; text: string }>;
    const assigned = new Set(Object.values(teams).flat());
    const spectators = players.filter((p) => !assigned.has(p.id));
    return (
        <Modal title="Wer ist in welchem Team?" onClose={onClose}>
            <ul className="space-y-3">
                {order.map((team) => (
                    <li key={team} className={`rounded-2xl border-2 bg-slate-800 p-3 ${info[team].ring}`}>
                        <p className={`flex items-center gap-2 font-bold ${info[team].text}`}>
                            <TeamToken team={team} size={18} letter={undefined} /> Team {info[team].label}
                            <span className="ml-auto text-sm text-slate-300">{fieldLabel(positions[team] || 0, goal)}{(positions[team] || 0) < goal && ` von ${goal}`}</span>
                        </p>
                        <ul className="mt-2 flex flex-wrap gap-2">
                            {players.filter((p) => teams[team].includes(p.id)).map(({ id, name }) => (
                                <li key={id} className={`max-w-full break-words rounded-lg px-3 py-1.5 ${id === me ? 'bg-white font-bold text-slate-900' : 'bg-slate-900'} ${isPresent(id) ? '' : 'opacity-60'}`}>
                                    {name}{id === me && ' (du)'}{id === actor && ', ist dran'}{!isPresent(id) && ', offline'}
                                </li>
                            ))}
                        </ul>
                    </li>
                ))}
            </ul>
            {spectators.length > 0 && <p className="mt-3 text-sm text-slate-300">Schaut zu: {spectators.map((p) => p.name).join(', ')}</p>}
        </Modal>
    );
}

/**
 * Ein Begriff, so groß wie der Platz es erlaubt. Lange Wörter werden kleiner statt mitten im Wort zu
 * brechen; reicht das nicht, trennt der Browser nach Silben (<html lang="de">).
 */
export function FitWord({ word, rem }: { word: string; rem: number }) {
    const longest = Math.max(1, ...word.split(/[\s-]+/).map((part) => part.length));
    return (
        <span className="block w-full [container-type:inline-size]">
            <span lang="de" className="block break-words text-balance font-black leading-tight [hyphens:auto] [-webkit-hyphens:auto]" style={{ fontSize: `max(0.95rem, min(${rem}rem, calc(100cqw / ${longest * 0.68})))` }}>{word}</span>
        </span>
    );
}

export function TimerBar({ remainingMs, totalMs, countdownMs, countdownTotalMs, paused, over, bar, big }: {
    remainingMs: number; totalMs: number; paused: boolean; bar: string;
    /** Zeit ganz vorbei, es wird nur noch gefragt, ob es rechtzeitig war. */
    over: boolean;
    /** Kurzer Countdown nach „Los“ samt der Sekunde bei 0; 0 sobald die eigentliche Zeit läuft. */
    countdownMs: number; countdownTotalMs: number;
    /** Groß für alle, die weder Karte noch Zeichnung vor sich haben. */
    big: boolean;
}) {
    const seconds = Math.ceil(remainingMs / 1000);
    const counting = countdownMs > 0;
    const share = counting ? Math.max(0, countdownMs - ZERO_MS) / (countdownTotalMs - ZERO_MS) : remainingMs / totalMs;
    const urgent = !paused && !counting && !over && seconds <= 10;
    return (
        <div role="timer" aria-label={counting ? `Start in ${countToZero(countdownMs)}` : `Noch ${seconds} Sekunden`} className={`flex items-center ${big ? 'flex-col gap-4 py-8' : 'gap-3'}`}>
            <span className={`shrink-0 font-black tabular-nums ${big ? 'text-9xl leading-none' : 'w-14 text-right text-3xl'} ${urgent ? 'text-red-400 motion-safe:animate-pulse' : paused ? 'text-slate-400' : ''}`}>
                {counting ? countToZero(countdownMs) : seconds}
            </span>
            <span className={`h-3 overflow-hidden rounded-full bg-slate-950/60 ${big ? 'w-full' : 'flex-1'}`}>
                <span
                    className={`block h-full rounded-full motion-safe:transition-[width] motion-safe:duration-300 motion-safe:ease-linear ${urgent ? 'bg-red-500' : paused ? 'bg-slate-500' : bar}`}
                    style={{ width: `${Math.min(1, share) * 100}%` }}
                />
            </span>
            {paused && <span className="shrink-0 text-sm font-bold text-slate-300">Pause</span>}
        </div>
    );
}
