import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Eye, Heart, Moon, Skull, Sun, Undo2, Users, Volume2, X } from 'lucide-react';
import { useWakeLock } from '../hooks/useWakeLock';
import WerwolfBallot from './WerwolfBallot';
import { HoldRoleCard } from './WerwolfRoleCard';
import { ROLES, roleInfo } from './werwolfRoles';
import WerwolfTimer from './WerwolfTimer';
import {
    REASONS, announced, attacked, buildNightSteps, chooseLovers, chooseVictim, closeBallot, correct, currentStep, guard, heal, hunterShot, markByRaven, nextStep, openBallot, poison, tally, validVotes, vote, voters, winnerInfo,
    type Death, type Game, type Role, type Rules, type Step, type Votes,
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
    /** Stimmen der Handys bei der Abstimmung am Handy. */
    votes?: Votes;
    /** Hinweis ganz oben, z. B. wenn der Partyleiter für den Erzähler einspringt. */
    note?: string;
    onAbort?: () => void;
}

/** Was am Tisch laut gesagt wird. Ob nachts Wolf oder Hexe schuld war, bleibt geheim. */
const DEATHS: Record<string, string> = { Voting: 'wird gehängt', Jäger: 'wird erschossen', Liebeskummer: 'stirbt aus Liebeskummer' };
/** Schließt den vorigen Schritt ab. Die Seherin schläft schon auf ihrem eigenen Ergebnis-Bildschirm ein. */
const CLOSING: Partial<Record<Step, string>> = {
    AMOR: 'Amor, schlaf ein.', LEIBWAECHTER: 'Leibwächter, schlaf ein.',
    HEXE: 'Hexe, schlaf ein.', RABE: 'Rabe, schlaf ein.',
};
/** Warum nachts niemand gestorben ist, nur für den Erzähler. */
const SAVED: Record<NonNullable<Game['saved']>['by'], string> = {
    LEIBWAECHTER: 'wurde vom Leibwächter beschützt', HEXE: 'wurde von der Hexe gerettet', DORFAELTESTER: 'hat als Dorfältester den ersten Angriff überlebt',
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

export default function WerwolfNarrator({ actors, game, rules, onGame, phones = false, votes = {}, note, onAbort }: Props) {
    /** Gilt nur für den Bildschirm, auf dem getippt wurde: Schießt der Jäger auf seinem Handy, bleibt hier nichts ausgewählt. */
    const [pick, setPick] = useState<{ screen: string; keys: string[] }>({ screen: '', keys: [] });
    const [poisoning, setPoisoning] = useState(false);
    const [showRoles, setShowRoles] = useState(false);
    /** Wessen Karte gerade allein zu sehen ist, weil jemand die Rolle vergessen hat. */
    const [cardOf, setCardOf] = useState<string | null>(null);
    /** Rein lokal: Lädt der Erzähler vor der ersten Nacht neu, kommt die Einführung noch einmal. */
    const [introStep, setIntroStep] = useState<'FLOW' | 'ROLES' | 'DONE'>('FLOW');
    const [history, setHistory] = useState<Game[]>([]);
    /** Nacht, in der schon alle schlafen. Rein lokal: nach einem Neuladen kommt die Ansage noch einmal. */
    const [asleep, setAsleep] = useState(0);
    const scrollRef = useRef<HTMLDivElement>(null);
    useWakeLock(true);

    const nameOf = (key: string | null) => actors.find((a) => a.key === key)?.name ?? 'Unbekannt';
    const reset = () => { setPick({ screen: '', keys: [] }); setPoisoning(false); };
    const show = (next: Game) => {
        reset();
        // Neue Nacht oder zurück in den Tag: neu ansagen.
        if (next.dayNumber !== game.dayNumber) setAsleep(0);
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
    const step = currentStep(game);
    const nightSteps = buildNightSteps(game);
    // Eigener Schritt vor jeder Nacht, in dem alle einschlafen.
    const nightfall = !game.isDay && !game.news && !game.pendingHunter && !game.winner && game.stepIndex === 0 && !game.seerTarget && asleep !== game.dayNumber;
    const intro = nightfall && game.dayNumber === 1 && introStep !== 'DONE';
    const screen = [game.dayNumber, step, game.news, game.seerTarget, game.pendingHunter, game.winner, nightfall, intro && introStep, poisoning, game.ballot?.id, !!game.ballot?.votes].join();
    const picked = pick.screen === screen ? pick.keys : [];
    const target = picked[0] ?? null;
    const next: Action = { label: 'Weiter', run: () => apply(nextStep(game)) };
    const act = (label: (name: string) => string, run: (key: string) => Game): Action | null =>
        (target ? { label: label(nameOf(target)), run: () => apply(run(target)) } : null);

    const roleName = (key: string) => ROLES[game.playerState[key]?.role]?.name;
    const sayDeath = ({ key, reason }: Death) => `${nameOf(key)} ${DEATHS[reason] ?? 'ist gestorben'}. Rolle: ${roleName(key)}.`;
    // Wie viele Werwölfe diese Nacht wach waren. Am Morgen zählt auch mit, wer gerade erst gestorben ist.
    const wolves = Object.entries(game.playerState)
        .filter(([k, s]) => s.role === 'WERWOLF' && (s.alive || (game.isDay && game.recentDeaths.some((d) => d.key === k)))).length;
    /** Einzahl, sobald nur noch ein Werwolf lebt. */
    const pack = (one: string, many: string) => (wolves === 1 ? one : many);
    const closing = (previous: Step | null): string[] => {
        if (previous === 'WERWOLF') return [pack('Werwolf, schlaf ein.', 'Werwölfe, schlaft ein.')];
        if (previous === 'GUENSTLING') return [`${pack('Hand', 'Hände')} runter. Günstling, schlaf ein.`];
        return previous && CLOSING[previous] ? [CLOSING[previous]] : [];
    };
    /** Wer im vorigen Schritt wach war, schläft jetzt ein. */
    const before = closing(nightSteps[game.stepIndex - 1] ?? null);
    const finish = (): Pick<View, 'main'> & { lines: string[] } => {
        const { title, sub } = winnerInfo(game.winner!, game.playerState);
        return { lines: [title, sub], main: { label: 'Ergebnis zeigen', run: () => apply({ ...game, news: false, over: true }) } };
    };

    /** Was gerade passiert ist: am Morgen, nach der Abstimmung und nach dem Schuss des Jägers. */
    const newsView = (): View => {
        const deaths = game.recentDeaths;
        // Nach dem Jäger-Schuss steht der Tag noch auf Morgen, geweckt sind aber schon alle.
        const morning = game.isDay && game.stepIndex === 0 && !deaths.some((d) => d.reason === 'Jäger');
        const end = game.winner && !game.pendingHunter ? finish() : null;
        const secret = [
            ...deaths.filter((d) => d.reason in REASONS).map((d) => `${nameOf(d.key)} ${REASONS[d.reason]}`),
            ...(game.saved ? [`${nameOf(game.saved.key)} ${SAVED[game.saved.by]}`] : []),
        ];
        if (game.spared) {
            return {
                say: [`${nameOf(game.spared)} wird nicht gehängt. Rolle: ${roleName(game.spared)}.`, `${nameOf(game.spared)} lebt weiter, stimmt aber nicht mehr ab.`],
                main: { label: 'Weiter', run: () => apply(announced(game)) },
            };
        }
        return {
            say: [
                ...(morning ? [...closing(game.lastStep), 'Es wird Tag. Alle wachen auf.'] : []),
                ...(deaths.length ? deaths.map(sayDeath) : ['Niemand ist gestorben.']),
                ...(end?.lines ?? []),
            ],
            hint: morning && secret.length > 0 ? `Nur für dich: ${secret.join(', ')}.` : undefined,
            main: end?.main ?? {
                label: game.isDay && game.stepIndex === 0 && !game.pendingHunter ? 'Zur Abstimmung' : 'Weiter',
                run: () => apply(announced(game)),
            },
        };
    };

    const witchView = (): View => {
        const { healUsed, poisonUsed } = game.witchState;
        const victim = attacked(game);
        const canHeal = !!victim && !healUsed && (rules.witchSelfHeal || game.playerState[victim]?.role !== 'HEXE');
        /** Mit der Sonderregel ist nach dem ersten Trank für diese Nacht Schluss. */
        const done = !!rules.witchOnePotion && (game.healed || !!game.poisonVictim);
        const offerHeal = canHeal && !done;
        if (poisoning) {
            return {
                say: ['Hexe, wen willst du vergiften?'],
                choices: living.filter((k) => game.playerState[k].role !== 'HEXE' && (k !== victim || game.healed)),
                main: act((n) => `${n} vergiften`, (k) => poison(game, k)),
                extra: [{ label: 'Doch nicht', run: reset }],
            };
        }
        return {
            // Immer derselbe Text: Fehlt ein Satz, weiß der ganze Tisch, welcher Trank leer ist.
            say: [...before, 'Hexe, wach auf.', 'Willst du das Opfer retten?', 'Willst du jemanden vergiften?'],
            hint: [
                `${awake('HEXE')}.`,
                !!victim && !healUsed && !canHeal && 'Sie ist selbst das Opfer und darf sich nicht selbst retten.',
                done && 'Es geht nur ein Trank pro Nacht.',
                healUsed && !game.healed && 'Der Heiltrank ist leer, zeig kein Opfer.',
                poisonUsed && !game.poisonVictim && 'Der Gifttrank ist leer.',
                (healUsed || poisonUsed) && !game.healed && !game.poisonVictim && 'Lies trotzdem alles vor, damit es niemand merkt.',
            ].filter(Boolean).join(' '),
            info: (
                <div className="rounded-2xl bg-slate-900/80 border border-slate-700 p-4 text-lg space-y-1">
                    <p>{victim ? <>Opfer: <b className="text-red-400">{nameOf(victim)}</b>{offerHeal && ' (zeig der Hexe, wer es ist)'}</> : `Kein Opfer in dieser Nacht${game.wolfVictim ? `: Der Leibwächter beschützt ${nameOf(game.wolfVictim)}` : ''}`}</p>
                    {game.healed && <p className="font-bold text-green-400">{nameOf(victim)} wird gerettet.</p>}
                    {game.poisonVictim && <p className="font-bold text-pink-400">{nameOf(game.poisonVictim)} wird vergiftet.</p>}
                </div>
            ),
            main: next,
            extra: [
                ...(offerHeal ? [{ label: `${nameOf(victim)} retten`, run: () => apply(heal(game)) }] : []),
                ...(poisonUsed || done ? [] : [{ label: 'Gift einsetzen', run: () => setPoisoning(true) }]),
            ],
        };
    };

    const seerView = (): View => {
        const seen = game.seerTarget;
        if (!seen) {
            return {
                say: [...before, 'Seherin, wach auf.', 'Zeig auf eine Person.', rules.seerExactRole ? 'Ich zeige dir ihre Rolle.' : 'Daumen hoch heißt Werwolf, Daumen runter heißt kein Werwolf.'],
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
                    <p className="mt-2 text-lg">
                        {rules.seerExactRole ? 'Zeig ihr stumm diesen Bildschirm.'
                            : <>Zeig ihr stumm: <b>{game.playerState[seen].role === 'WERWOLF' ? '👍 Daumen hoch: Werwolf' : '👎 Daumen runter: kein Werwolf'}</b></>}
                    </p>
                </div>
            ),
            main: next,
        };
    };

    const introView = (): View => {
        if (introStep === 'FLOW') {
            return {
                say: [
                    'Nachts schlafen alle. Nur wen ich aufrufe, öffnet die Augen.',
                    'Tagsüber beratet ihr euch und hängt eine Person.',
                    pack(
                        'Das Dorf gewinnt, wenn der Werwolf tot ist. Der Werwolf gewinnt, sobald nur noch eine andere Person lebt.',
                        'Das Dorf gewinnt, wenn alle Werwölfe tot sind. Die Werwölfe gewinnen, sobald sie so viele sind wie alle anderen.',
                    ),
                ],
                main: { label: 'Rollen erklären', run: () => setIntroStep('ROLES') },
                extra: [{ label: 'Überspringen', run: () => setIntroStep('DONE') }],
            };
        }
        const inPlay = (Object.keys(ROLES) as Role[])
            .map((role) => ({ ...roleInfo(role, rules), role, count: Object.values(game.playerState).filter((s) => s.role === role).length }))
            .filter((r) => r.count > 0);
        return {
            say: ['Diese Rollen sind im Spiel:'],
            info: (
                <ul aria-label="Rollen im Spiel" className="space-y-3">
                    {inPlay.map((r) => (
                        <li key={r.role}>
                            <p className={`text-xl font-bold ${r.color}`}>{r.count > 1 ? `${r.count} × ${r.name}` : r.name}</p>
                            <p className="text-lg leading-snug">
                                {r.role === 'WERWOLF' ? pack('Wählt jede Nacht ein Opfer.', 'Wählen jede Nacht gemeinsam ein Opfer.') : r.short}
                            </p>
                        </li>
                    ))}
                </ul>
            ),
            main: { label: 'Weiter', run: () => setIntroStep('DONE') },
        };
    };

    const ravenLine = game.raven && game.playerState[game.raven]?.alive ? [`Der Rabe gibt ${nameOf(game.raven)} zwei zusätzliche Stimmen.`] : [];
    const muted = living.filter((k) => game.playerState[k].noVote);
    const noVote = muted.length > 0 ? `Ohne Stimme: ${joinNames(muted.map(nameOf))}. ` : '';

    const byPhone = phones && !!rules.phoneVote;
    const nobody: Action = { label: 'Niemand wird gehängt', run: () => apply(vote(game, null)) };
    const voteView = (): View => {
        const { ballot } = game;
        const noBallot = () => apply({ ...game, ballot: null });
        if (!ballot) {
            return {
                say: [...ravenLine, 'Beratet euch: Wen wollt ihr hängen?', byPhone ? 'Danach stimmt ihr am Handy ab.' : 'Auf drei zeigen alle gleichzeitig auf eine Person.'],
                hint: byPhone
                    ? `${noVote}Streikt ein Handy, stimmt in echt ab und tippe das Ergebnis hier an.`
                    : `${noVote}Gleichstand: noch einmal abstimmen, nur zwischen diesen Personen. Bleibt es dabei, hängt niemand.`,
                choices: living,
                main: act((n) => `${n} hängen`, (k) => vote(game, k)) ?? (byPhone ? { label: 'Abstimmung am Handy öffnen', run: () => apply(openBallot(game)) } : null),
                extra: [nobody],
            };
        }
        if (!ballot.votes) {
            const all = voters(game);
            const missing = all.filter((k) => !(k in validVotes(game, votes)));
            return {
                say: [ballot.runoff ? `Stichwahl zwischen ${joinNames(ballot.options.map(nameOf))}.` : 'Stimmt jetzt am Handy ab.'],
                info: (
                    <div className="rounded-2xl border border-slate-600 bg-slate-900 p-4 text-lg [overflow-wrap:anywhere]">
                        <p className="font-bold">{all.length - missing.length} von {all.length} haben gewählt</p>
                        {missing.length > 0 && <p className="text-slate-300">Es {missing.length > 1 ? 'fehlen' : 'fehlt'} noch: {joinNames(missing.map(nameOf))}</p>}
                    </div>
                ),
                main: { label: 'Auswerten', run: () => apply(closeBallot(game, votes)) },
                extra: [{ label: 'Abbrechen', run: noBallot }],
            };
        }
        const { top } = tally(game);
        const tie = top.length > 1;
        return {
            say: [
                top.length === 0 ? 'Niemand hat eine Stimme bekommen.' : tie ? `Gleichstand zwischen ${joinNames(top.map(nameOf))}.` : `Die meisten Stimmen hat ${nameOf(top[0])}.`,
                ...(tie && !ballot.runoff ? ['Es gibt eine Stichwahl.'] : []),
            ],
            info: <WerwolfBallot game={game} nameOf={nameOf} />,
            main: top.length === 1 ? { label: `${nameOf(top[0])} hängen`, run: () => apply(vote(game, top[0])) }
                : tie && !ballot.runoff ? { label: 'Stichwahl öffnen', run: () => apply(openBallot(game, top)) } : nobody,
            extra: [{ label: 'Selbst entscheiden', run: noBallot }],
        };
    };

    const stepView = (): View => {
        if (game.news || (step === 'DAY_DEATHS' && !game.pendingHunter && !game.winner)) return newsView();
        if (game.pendingHunter) {
            return {
                say: ['Jäger, wen nimmst du mit?'],
                hint: `${nameOf(game.pendingHunter)} zeigt auf eine Person, tippe sie an.${phones ? ' Das geht auch auf dem eigenen Handy des Jägers.' : ''}`,
                choices: living,
                main: act((n) => `${n} erschießen`, (k) => hunterShot(game, k)),
                extra: [{ label: 'Niemanden', run: () => apply(hunterShot(game, null)) }],
            };
        }
        if (game.winner) {
            const { lines, main } = finish();
            return { say: lines, main };
        }
        if (intro) return introView();
        if (nightfall) {
            const phonesDown = !phones ? [] : game.dayNumber === 1
                ? ['Schaut euch jetzt eure Rolle an.', 'Legt die Handys verdeckt hin.'] : ['Handys verdeckt hinlegen.'];
            return { say: [...phonesDown, 'Es wird Nacht.', 'Alle schließen die Augen.'], main: { label: 'Alle schlafen', run: () => setAsleep(game.dayNumber) } };
        }
        switch (step) {
            case 'AMOR': return {
                say: ['Amor, wach auf.', 'Zeig auf zwei Personen, die sich verlieben.'],
                hint: awake('AMOR'),
                choices: living,
                max: 2,
                main: picked.length === 2 ? { label: `${joinNames(picked.map(nameOf))} verlieben`, run: () => apply(chooseLovers(game, picked)) } : null,
            };
            case 'LOVERS_MEET': return {
                say: [...before, 'Liebespaar, wacht auf und seht euch an.', 'Stirbt eine Person, stirbt auch die andere. Ihr gewinnt zusammen, wenn nur ihr übrig seid.', 'Schlaft wieder ein.'],
                hint: `Tippe ${joinNames(living.filter((k) => game.playerState[k].inLove).map(nameOf))} vorher leise an der Schulter an.`,
                main: next,
            };
            case 'GUENSTLING': return {
                say: [...before, 'Günstling, wach auf.', pack('Werwolf, heb eine Hand, aber lass die Augen zu.', 'Werwölfe, hebt eine Hand, aber lasst die Augen zu.')],
                hint: `${awake('GUENSTLING')}. Hand oben: ${joinNames(withRole('WERWOLF').map(nameOf))}.`,
                main: next,
            };
            case 'LEIBWAECHTER': return {
                say: [...before, 'Leibwächter, wach auf.', 'Zeig auf eine Person, die du beschützt.'],
                hint: `${awake('LEIBWAECHTER')}.${game.lastGuarded ? ` ${nameOf(game.lastGuarded)} war letzte Nacht dran und steht nicht zur Wahl.` : ''}`,
                choices: living.filter((k) => k !== game.lastGuarded),
                main: act((n) => `${n} beschützen`, (k) => guard(game, k)),
                extra: [{ label: 'Niemanden', run: () => apply(guard(game, null)) }],
            };
            case 'RABE': return {
                say: [...before, 'Rabe, wach auf.', 'Zeig auf eine Person, die zwei zusätzliche Stimmen bekommt.'],
                hint: `${awake('RABE')}.`,
                choices: living,
                main: act((n) => `${n} markieren`, (k) => markByRaven(game, k)),
                extra: [{ label: 'Niemanden', run: () => apply(markByRaven(game, null)) }],
            };
            case 'SEHERIN': return seerView();
            case 'WERWOLF': return {
                say: [...before, ...(wolves === 1 ? ['Werwolf, wach auf.', 'Zeig auf ein Opfer.'] : ['Werwölfe, wacht auf.', 'Einigt euch auf ein Opfer.'])],
                hint: `${awake('WERWOLF')}.${withRole('KLEINES_MAEDCHEN').length ? ' Das kleine Mädchen darf blinzeln.' : ''}`,
                choices: living,
                main: act((n) => `${n} ist das Opfer`, (k) => chooseVictim(game, k)),
                extra: [{ label: 'Kein Opfer', run: () => apply(chooseVictim(game, null)) }],
            };
            case 'HEXE': return witchView();
            case 'DAY_VOTE': return voteView();
            // Eine Nacht, in der niemand aufwacht.
            default: return { say: ['Die Nacht ist ruhig.'], main: next };
        }
    };

    const view = stepView();
    // Jeder Schritt beginnt oben, auch wenn vorher bis zu den letzten Namen gescrollt war.
    useEffect(() => { if (scrollRef.current) scrollRef.current.scrollTop = 0; }, [screen]);

    const tap = (key: string) => {
        if (view.onTap) view.onTap(key);
        else if (picked.includes(key)) setPick({ screen, keys: picked.filter((k) => k !== key) });
        else setPick({ screen, keys: view.max === 2 ? [...picked, key].slice(-2) : [key] });
    };

    return (
        <div className={`h-dvh text-white flex flex-col ${game.isDay ? 'bg-orange-950' : 'bg-slate-950'}`}>
            <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto">
            <div className="max-w-xl mx-auto px-4 pt-4 pb-6 space-y-4">
                {/* Rechts oben liegt das Spielmenü. */}
                <p className="pr-36 min-h-10 flex items-center gap-2 text-lg font-bold">
                    {game.isDay ? <Sun className="text-yellow-400 shrink-0" /> : <Moon className="text-indigo-300 shrink-0" />}
                    <span>{game.isDay ? 'Tag' : 'Nacht'} {game.dayNumber}</span>
                    {!game.isDay && !game.pendingHunter && !game.news && !game.winner && !nightfall && nightSteps.length > 0 && (
                        <span className="text-sm font-normal text-slate-300">{game.stepIndex + 1} von {nightSteps.length}</span>
                    )}
                </p>
                {note && <p className="text-sm text-amber-300">{note}</p>}

                <section aria-label="Vorlesen" aria-live="polite" className={`rounded-3xl p-5 border-2 ${game.isDay ? 'bg-orange-900/60 border-orange-500/60' : 'bg-indigo-950 border-indigo-500/60'}`}>
                    <p className="text-sm font-bold text-slate-300 flex items-center gap-1.5 mb-2"><Volume2 size={16} /> Vorlesen</p>
                    {view.say.map((line, i) => <p key={i} className="text-2xl font-bold leading-snug [overflow-wrap:anywhere]">{line}</p>)}
                </section>

                {step === 'DAY_VOTE' && !game.news && !game.pendingHunter && !game.winner && !game.ballot?.votes && <WerwolfTimer />}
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

            {showRoles && cardOf && game.playerState[cardOf] && (
                <div role="dialog" aria-modal="true" aria-label={`Rolle von ${nameOf(cardOf)}`} className="fixed inset-0 z-[90] flex flex-col justify-center gap-4 bg-slate-950 p-4">
                    <p className="text-center text-xl font-bold [overflow-wrap:anywhere]">Gib das Handy {nameOf(cardOf)}</p>
                    <HoldRoleCard label={`Rolle von ${nameOf(cardOf)}`} role={game.playerState[cardOf].role} rules={rules} />
                    <button onClick={() => setCardOf(null)} className="min-h-14 rounded-2xl bg-indigo-600 text-xl font-bold">Fertig</button>
                </div>
            )}
            {showRoles && !cardOf && (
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
                                <div key={a.key} className="rounded-2xl bg-slate-800 border border-slate-700 p-3 flex flex-wrap items-center gap-2">
                                    <div className="basis-full min-w-0">
                                        <p className={`text-lg font-bold flex items-center gap-1.5 [overflow-wrap:anywhere] ${s.alive ? '' : 'line-through text-slate-400'}`}>{a.name}{!s.alive && <Skull size={16} className="shrink-0 text-red-400" />}</p>
                                        <p className={`font-bold ${ROLES[s.role]?.color}`}>{ROLES[s.role]?.name}</p>
                                    </div>
                                    <button onClick={() => setCardOf(a.key)} aria-label={`Karte von ${a.name} zeigen`} className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-600 text-sm font-bold">
                                        <Eye size={18} /> Karte zeigen
                                    </button>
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
