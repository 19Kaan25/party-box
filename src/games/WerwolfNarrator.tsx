import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Heart, Moon, Skull, Sun, Undo2, Users, Volume2, X } from 'lucide-react';
import { WERWOLF_ROLES } from '../constants/gameData';
import { useWakeLock } from '../hooks/useWakeLock';
import {
    buildNightSteps, chooseLovers, chooseVictim, correct, currentStep, heal, hunterShot, nextStep, poison, vote,
    type Game, type Role, type Rules,
} from './werwolfLogic';

/**
 * Erzähler-Ansicht für beide Werwolf-Modi: ein Schritt pro Bildschirm. Oben steht, was man vorliest,
 * darunter wen man antippt, unten ein großer Knopf, der sagt, was gleich passiert.
 * Rollen stehen nur unter „Rollen“, damit ein Blick aufs Handy möglichst wenig verrät.
 */
interface Props {
    actors: { key: string; name: string }[];
    game: Game;
    rules: Rules;
    onGame: (next: Game) => void;
    /** Jeder hat sein Handy: Liebespaar und Jäger sehen dort selbst, was los ist. */
    phones?: boolean;
    /** Hinweis ganz oben, z. B. wenn der Partyleiter für den Erzähler einspringt. */
    note?: string;
    onAbort?: () => void;
}

const ROLES = WERWOLF_ROLES as Record<Role, { name: string; color: string }>;
const REASONS: Record<string, string> = {
    Wolf: 'von den Werwölfen gefressen', Hexe: 'von der Hexe vergiftet', Voting: 'vom Dorf gehängt',
    Liebeskummer: 'aus Liebeskummer', Jäger: 'vom Jäger erschossen',
};
const HISTORY_MAX = 30;
const joinNames = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} und ${names.at(-1)}`);

interface Action { label: string; run: () => void }
interface View {
    say: string[];
    /** Nur für den Erzähler, nicht zum Vorlesen. */
    hint?: string;
    info?: ReactNode;
    choices?: string[];
    max?: number;
    onTap?: (key: string) => void;
    /** null = noch nichts ausgewählt. */
    main: Action | null;
    extra?: Action[];
}

export default function WerwolfNarrator({ actors, game, rules, onGame, phones = false, note, onAbort }: Props) {
    const [picked, setPicked] = useState<string[]>([]);
    const [poisoning, setPoisoning] = useState(false);
    const [showRoles, setShowRoles] = useState(false);
    const [history, setHistory] = useState<Game[]>([]);
    /** Nacht, in der schon alle schlafen. Rein lokal: nach einem Neuladen kommt die Ansage noch einmal. */
    const [asleep, setAsleep] = useState(0);
    const scrollRef = useRef<HTMLDivElement>(null);
    useWakeLock(true);

    const nameOf = (key: string | null) => actors.find((a) => a.key === key)?.name ?? 'Unbekannt';
    const reset = () => { setPicked([]); setPoisoning(false); };
    const show = (next: Game) => {
        reset();
        // Neue Nacht oder zurück in den Tag, auch ein nachgeholter Jäger-Schuss: neu ansagen.
        if (next.dayNumber !== game.dayNumber || next.pendingHunter) setAsleep(0);
        onGame(next);
    };
    const apply = (next: Game) => {
        setHistory((h) => [...h, game].slice(-HISTORY_MAX));
        show(next);
    };
    const undo = () => {
        const prev = history.at(-1);
        if (!prev) return;
        setHistory(history.slice(0, -1));
        show(prev);
    };

    const living = actors.filter((a) => game.playerState[a.key]?.alive).map((a) => a.key);
    const withRole = (role: Role) => living.filter((k) => game.playerState[k].role === role);
    const awake = (role: Role) => `Wach: ${joinNames(withRole(role).map(nameOf))}`;
    const step = currentStep(game, rules);
    const nightSteps = buildNightSteps(game, rules);
    const target = picked[0] ?? null;
    const next: Action = { label: 'Weiter', run: () => apply(nextStep(game, rules)) };
    const act = (label: (name: string) => string, run: (key: string) => Game): Action | null =>
        (target ? { label: label(nameOf(target)), run: () => apply(run(target)) } : null);

    const deaths = game.recentDeaths;
    const deathText = deaths.length === 0 ? 'Niemand ist gestorben.'
        : `Gestorben ${deaths.length === 1 ? 'ist' : 'sind'}: ${joinNames(deaths.map((d) => nameOf(d.key)))}.`;
    const deathList = deaths.length > 0 && (
        <ul className="rounded-2xl bg-slate-900/80 border border-slate-700 p-3 space-y-1">
            {deaths.map((d) => (
                <li key={d.key} className="flex items-start gap-2">
                    <Skull size={18} className="mt-1 shrink-0 text-red-400" />
                    <span><b>{nameOf(d.key)}</b> <span className="text-slate-300">({ROLES[game.playerState[d.key]?.role]?.name}), {REASONS[d.reason] ?? d.reason}</span></span>
                </li>
            ))}
        </ul>
    );

    const witchView = (): View => {
        const { healUsed, poisonUsed } = game.witchState;
        const victim = game.wolfVictim;
        const canHeal = !!victim && !healUsed && (rules.witchSelfHeal || game.playerState[victim]?.role !== 'HEXE');
        if (poisoning) {
            return {
                say: ['Hexe, wen willst du vergiften?'],
                choices: living.filter((k) => game.playerState[k].role !== 'HEXE' && (k !== victim || game.healed)),
                main: act((n) => `${n} vergiften`, (k) => poison(game, k)),
                extra: [{ label: 'Doch nicht', run: reset }],
            };
        }
        return {
            say: ['Werwölfe, schlaft ein.', 'Hexe, wach auf.', ...(canHeal ? ['Willst du das Opfer retten?'] : []), ...(poisonUsed ? [] : ['Willst du jemanden vergiften?'])],
            hint: `${awake('HEXE')}.${healUsed && poisonUsed && !game.healed && !game.poisonVictim ? ' Beide Tränke sind leer: kurz warten, damit es niemand merkt.' : ''}`,
            info: (
                <div className="rounded-2xl bg-slate-900/80 border border-slate-700 p-4 text-lg space-y-1">
                    <p>{victim ? <>Opfer: <b className="text-red-400">{nameOf(victim)}</b>{canHeal && ' (zeig der Hexe, wer es ist)'}</> : 'Kein Opfer in dieser Nacht'}</p>
                    {game.healed && <p className="font-bold text-green-400">{nameOf(victim)} wird gerettet.</p>}
                    {game.poisonVictim && <p className="font-bold text-pink-400">{nameOf(game.poisonVictim)} wird vergiftet.</p>}
                </div>
            ),
            main: next,
            extra: [
                ...(canHeal ? [{ label: `${nameOf(victim)} retten`, run: () => apply(heal(game)) }] : []),
                ...(poisonUsed ? [] : [{ label: 'Gift einsetzen', run: () => setPoisoning(true) }]),
            ],
        };
    };

    const seerView = (): View => {
        const seen = game.seerTarget;
        if (!seen) {
            return {
                say: ['Seherin, wach auf.', 'Zeig auf eine Person.'],
                hint: `${awake('SEHERIN')}. Tippe an, auf wen sie zeigt.`,
                choices: living.filter((k) => game.playerState[k].role !== 'SEHERIN'),
                onTap: (key) => apply({ ...game, seerTarget: key }),
                main: null,
            };
        }
        const role = ROLES[game.playerState[seen].role];
        return {
            say: ['Seherin, schlaf wieder ein.'],
            info: (
                <div className="rounded-2xl bg-slate-900/80 border-2 border-purple-500/60 p-4 text-center">
                    <p className="text-lg">{nameOf(seen)} ist</p>
                    <p className={`text-4xl font-black ${role.color}`}>{role.name}</p>
                    <p className="mt-2 text-lg">Zeig ihr stumm: <b>{game.playerState[seen].role === 'WERWOLF' ? '👎 Daumen runter' : '👍 Daumen hoch'}</b></p>
                </div>
            ),
            main: next,
        };
    };

    // Eigener Schritt vor jeder Nacht: erst das Ergebnis der Abstimmung ansagen, dann schlafen alle ein.
    const nightfall = !game.isDay && !game.pendingHunter && game.stepIndex === 0 && !game.seerTarget && asleep !== game.dayNumber;

    const stepView = (): View => {
        if (game.pendingHunter) {
            return {
                say: [`${nameOf(game.pendingHunter)} war der Jäger.`, 'Jäger, wen nimmst du mit?'],
                hint: phones ? 'Tippe an, wen er nennt. Er kann auch auf seinem eigenen Handy wählen.' : 'Tippe an, wen er nennt.',
                info: deathList,
                choices: living,
                main: act((n) => `${n} erschießen`, (k) => hunterShot(game, k)),
                extra: [{ label: 'Niemanden', run: () => apply(hunterShot(game, null)) }],
            };
        }
        if (nightfall) {
            return {
                say: [...(game.dayNumber > 1 ? [deathText] : []), 'Es wird Nacht.', 'Alle schließen die Augen.'],
                info: deathList,
                main: { label: 'Alle schlafen', run: () => setAsleep(game.dayNumber) },
            };
        }
        switch (step) {
            case 'AMOR': return {
                say: ['Amor, wach auf.', 'Zeig auf zwei Personen, die sich verlieben.'],
                hint: awake('AMOR'),
                choices: living,
                max: 2,
                main: picked.length === 2 ? { label: `${joinNames(picked.map(nameOf))} verlieben`, run: () => apply(chooseLovers(game, picked, rules)) } : null,
            };
            case 'LOVERS_MEET': return {
                say: ['Amor, schlaf ein.', 'Liebespaar, wacht auf und seht euch an.', 'Schlaft wieder ein.'],
                hint: `Tippe ${joinNames(living.filter((k) => game.playerState[k].inLove).map(nameOf))} vorher leise an der Schulter an.`,
                main: next,
            };
            case 'SEHERIN': return seerView();
            case 'WERWOLF': return {
                say: ['Werwölfe, wacht auf.', 'Einigt euch auf ein Opfer.'],
                hint: `${awake('WERWOLF')}.${withRole('KLEINES_MAEDCHEN').length ? ' Das kleine Mädchen darf blinzeln.' : ''}`,
                choices: living,
                main: act((n) => `${n} ist das Opfer`, (k) => chooseVictim(game, k, rules)),
                extra: [{ label: 'Kein Opfer', run: () => apply(chooseVictim(game, null, rules)) }],
            };
            case 'HEXE': return witchView();
            case 'DAY_DEATHS': return { say: ['Alle wachen auf.', deathText], info: deathList, main: { ...next, label: 'Zur Abstimmung' } };
            case 'DAY_VOTE': return {
                say: ['Beratet euch und stimmt ab.', 'Wen wollt ihr hängen?'],
                choices: living,
                main: act((n) => `${n} hängen`, (k) => vote(game, k)),
                extra: [{ label: 'Niemand wird gehängt', run: () => apply(vote(game, null)) }],
            };
            default: return { say: ['Die Nacht ist ruhig.'], main: next };
        }
    };

    const view = stepView();
    // Jeder Schritt beginnt oben, auch wenn vorher bis zu den letzten Namen gescrollt war.
    const screenKey = [game.dayNumber, step, game.seerTarget, game.pendingHunter, nightfall, poisoning].join();
    useEffect(() => { if (scrollRef.current) scrollRef.current.scrollTop = 0; }, [screenKey]);

    const tap = (key: string) => {
        if (view.onTap) view.onTap(key);
        else if (picked.includes(key)) setPicked(picked.filter((k) => k !== key));
        else setPicked(view.max === 2 ? [...picked, key].slice(-2) : [key]);
    };

    return (
        <div className={`h-dvh text-white flex flex-col ${game.isDay ? 'bg-orange-950' : 'bg-slate-950'}`}>
            <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto">
            <div className="max-w-xl mx-auto px-4 pt-4 pb-6 space-y-4">
                {/* Rechts oben liegt das Spielmenü. */}
                <p className="pr-36 min-h-10 flex items-center gap-2 text-lg font-bold">
                    {game.isDay ? <Sun className="text-yellow-400 shrink-0" /> : <Moon className="text-indigo-300 shrink-0" />}
                    <span>{game.isDay ? 'Tag' : 'Nacht'} {game.dayNumber}</span>
                    {!game.isDay && !game.pendingHunter && !nightfall && nightSteps.length > 0 && (
                        <span className="text-sm font-normal text-slate-300">{game.stepIndex + 1} von {nightSteps.length}</span>
                    )}
                </p>
                {note && <p className="text-sm text-amber-300">{note}</p>}

                <section aria-label="Vorlesen" aria-live="polite" className={`rounded-3xl p-5 border-2 ${game.isDay ? 'bg-orange-900/60 border-orange-500/60' : 'bg-indigo-950 border-indigo-500/60'}`}>
                    <p className="text-sm font-bold text-slate-300 flex items-center gap-1.5 mb-2"><Volume2 size={16} /> Vorlesen</p>
                    {view.say.map((line) => <p key={line} className="text-2xl font-bold leading-snug [overflow-wrap:anywhere]">{line}</p>)}
                </section>

                {view.info}
                {view.hint && <p className="text-base text-slate-300 [overflow-wrap:anywhere]">{view.hint}</p>}

                {view.choices && (
                    <div className="grid grid-cols-2 gap-2.5">
                        {view.choices.map((key) => (
                            <button
                                key={key}
                                onClick={() => tap(key)}
                                aria-pressed={view.onTap ? undefined : picked.includes(key)}
                                className={`min-h-16 rounded-2xl border-2 px-3 py-2 text-lg font-bold leading-tight [overflow-wrap:anywhere] active:scale-95 transition-transform ${picked.includes(key)
                                    ? 'bg-emerald-600 border-emerald-300' : 'bg-slate-800 border-slate-600'}`}
                            >
                                {nameOf(key)}
                            </button>
                        ))}
                    </div>
                )}
            </div>
            </div>

            <div className="shrink-0 border-t border-slate-700 bg-slate-900 pb-[env(safe-area-inset-bottom)]">
                <div className="max-w-xl mx-auto p-3 space-y-2">
                    {view.extra && view.extra.length > 0 && (
                        <div className="flex gap-2">
                            {view.extra.map((a) => (
                                <button key={a.label} onClick={a.run} className="flex-1 min-w-0 min-h-12 rounded-2xl border border-slate-500 bg-slate-800 px-2 font-bold [overflow-wrap:anywhere]">{a.label}</button>
                            ))}
                        </div>
                    )}
                    {!view.onTap && (
                        <button
                            onClick={view.main?.run}
                            disabled={!view.main}
                            className={`w-full min-h-16 rounded-2xl px-3 text-xl font-black flex items-center justify-center gap-2 [overflow-wrap:anywhere] disabled:bg-slate-800 disabled:text-slate-400 ${game.isDay ? 'bg-orange-600' : 'bg-indigo-600'}`}
                        >
                            {view.main?.label ?? (view.max === 2 ? 'Erst zwei antippen' : 'Erst antippen')}
                            {view.main && <ArrowRight size={22} className="shrink-0" />}
                        </button>
                    )}
                    <div className="flex justify-between text-slate-300">
                        {history.length > 0
                            ? <button onClick={undo} className="min-h-11 px-3 flex items-center gap-1.5 font-bold"><Undo2 size={18} /> Zurück</button>
                            : <span />}
                        <button onClick={() => setShowRoles(true)} className="min-h-11 px-3 flex items-center gap-1.5 font-bold"><Users size={18} /> Rollen</button>
                    </div>
                </div>
            </div>

            {showRoles && (
                <div role="dialog" aria-modal="true" aria-label="Alle Rollen" className="fixed inset-0 z-[90] bg-slate-950 overflow-y-auto">
                    <div className="max-w-xl mx-auto p-4 space-y-2">
                        <div className="flex items-center justify-between mb-2">
                            <h2 className="text-2xl font-black">Alle Rollen</h2>
                            <button onClick={() => setShowRoles(false)} aria-label="Schließen" className="p-3 rounded-xl bg-slate-800"><X size={22} /></button>
                        </div>
                        <p className="text-sm text-slate-400">Hier korrigierst du auch Fehler. Jäger und Liebeskummer löst das nicht aus.</p>
                        {actors.map((a) => {
                            const s = game.playerState[a.key];
                            if (!s) return null;
                            return (
                                <div key={a.key} className="rounded-2xl bg-slate-800 border border-slate-700 p-3 flex items-center gap-2">
                                    <div className="flex-1 min-w-0">
                                        <p className={`text-lg font-bold flex items-center gap-1.5 [overflow-wrap:anywhere] ${s.alive ? '' : 'line-through text-slate-400'}`}>{a.name}{!s.alive && <Skull size={16} className="shrink-0 text-red-400" />}</p>
                                        <p className={`font-bold ${ROLES[s.role]?.color}`}>{ROLES[s.role]?.name}</p>
                                    </div>
                                    <button
                                        onClick={() => apply(correct(game, a.key, { inLove: !s.inLove }))}
                                        aria-label={`${a.name}: verliebt`}
                                        aria-pressed={s.inLove}
                                        className={`min-h-11 min-w-11 rounded-xl border flex items-center justify-center ${s.inLove ? 'bg-rose-600 border-rose-400' : 'border-slate-600 text-slate-400'}`}
                                    >
                                        <Heart size={18} />
                                    </button>
                                    <button
                                        onClick={() => apply(correct(game, a.key, { alive: !s.alive }))}
                                        aria-label={`${a.name}: ${s.alive ? 'tot' : 'lebt wieder'}`}
                                        className="min-h-11 w-28 rounded-xl border border-slate-600 text-sm font-bold"
                                    >
                                        {s.alive ? 'Ist tot' : 'Lebt wieder'}
                                    </button>
                                </div>
                            );
                        })}
                        {onAbort && <button onClick={onAbort} className="w-full min-h-12 text-red-300 underline">Spiel ohne Punkte abbrechen</button>}
                    </div>
                </div>
            )}
        </div>
    );
}
