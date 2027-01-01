import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Timer } from 'lucide-react';
import { Stepper } from '../components/SetupShell';
import { FIELD, SECONDARY } from '../components/ui';
import { useWakeLock } from '../hooks/useWakeLock';
import type { LobbyPlayer } from '../lib/legacyPatch';
import { serverNowMs } from '../lib/supabase';
import { beep, unlockAudio } from '../utils/sound';
import { TeamToken } from './ActivityBoard';
import CodenamesBoard from './CodenamesBoard';
import {
    MAX_CLUE, TEAMS, TEAM_NAMES, clueProblem, marksOf, timeLeft,
    type BoardCard, type Lineup, type Marks, type Move, type Round, type Setup, type Team,
} from './codenamesLogic';

const BAND: Record<Team, string> = { red: 'bg-red-700', blue: 'bg-blue-700' };
/** Im Zahlenfeld steht hinter der 9 das ∞, gespeichert als null. */
const UNLIMITED = 10;
const RETRY_MS = 3000;
const countText = (count: number | null) => count ?? '∞';
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const listNames = (names: string[]) => new Intl.ListFormat('de').format(names);

interface Props {
    players: LobbyPlayer[];
    me: string;
    isHost: boolean;
    board: BoardCard[];
    round: Round;
    lineup: Lineup;
    setup: Setup;
    marks?: Marks;
    onMove: (move: Move) => Promise<void>;
    onMark: (cards: number[]) => void;
}

export default function CodenamesPlay({ players, me, isHost, board, round, lineup, setup, marks, onMove, onMark }: Props) {
    const { turn, team, clue, revealed } = round;
    const [now, setNow] = useState(serverNowMs);
    // Die Auswahl trägt ihren Zug mit sich und verfällt so von selbst.
    const [selection, setSelection] = useState({ turn: 0, card: -1 });
    const [failed, setFailed] = useState(false);
    const expiredRef = useRef('');
    const beepedRef = useRef('');
    useWakeLock(true);

    const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? '?';
    const myTeam = TEAMS.find((t) => lineup.teams[t].includes(me));
    const isChief = !!myTeam && lineup.spymasters[myTeam] === me;
    const chief = lineup.spymasters[team];
    const actors = (clue ? lineup.teams[team].filter((id) => id !== chief) : [chief])
        .filter((id): id is string => players.some((p) => p.id === id));
    // Ist niemand mehr da, der dran wäre, rettet der Host den Zug. Sonst hinge die Partie fest.
    const rescuing = isHost && actors.length === 0;
    const acting = rescuing || actors.includes(me);

    const timed = !!(setup.chiefSeconds || setup.agentSeconds);
    useEffect(() => {
        if (!timed) return;
        const timer = setInterval(() => setNow(serverNowMs()), 250);
        return () => clearInterval(timer);
    }, [timed]);
    const seconds = timeLeft(round, setup, now);

    useEffect(() => {
        const step = `${turn}-${clue ? 'agents' : 'chief'}`;
        if (seconds !== 0 || expiredRef.current === step) return;
        expiredRef.current = step;
        if (acting && beepedRef.current !== step) beep(660, 600, 'sine');
        beepedRef.current = step;
        // Beim Chef piept es nur. Mehrere dürfen das Ende melden, es zählt einmal.
        if (!clue || !(acting || isHost)) return;
        // Ohne Netz in Ruhe neu versuchen.
        onMove({ type: 'timeout', turn, at: serverNowMs() }).catch(() => { setTimeout(() => { expiredRef.current = ''; }, RETRY_MS); });
    }, [seconds, now, turn, clue, acting, isHost, onMove]);

    const send = (move: Move) => { onMove(move).then(() => setFailed(false), () => setFailed(true)); };

    const selected = acting && clue && selection.turn === turn && !revealed[selection.card] ? board[selection.card] : undefined;
    const myMarks = marks?.[me]?.turn === turn ? marks[me].cards : [];
    const shownMarks = Object.fromEntries(
        Object.entries(myTeam ? marksOf(marks, turn, lineup.teams[myTeam]) : {}).map(([card, ids]) => [card, ids.map(nameOf)]),
    );

    // Ein Fehltipp beendet den Zug, also heißt „schon aufgedeckt“: Zu diesem Hinweis ist etwas gefunden.
    const mustGuess = !!clue && !rescuing && round.clues[round.clues.length - 1].found === 0;

    let status;
    if (!clue) status = acting ? 'Gib deinem Team einen Hinweis' : `${actors.map(nameOf).join('') || TEAM_NAMES[team]} überlegt einen Hinweis`;
    else {
        const rest = clue.guesses === Infinity ? 'beliebig viele Karten' : clue.guesses === 1 ? 'noch 1 Karte' : `noch ${clue.guesses} Karten`;
        status = acting ? `Ratet: ${rest}${mustGuess ? ', mindestens eine' : ''}` : `${listNames(actors.map(nameOf)) || TEAM_NAMES[team]} ${actors.length > 1 ? 'raten' : 'rät'}: ${rest}`;
    }

    return (
        <div className="flex min-h-dvh flex-col bg-slate-900 text-white" onPointerDown={unlockAudio}>
            <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-2 px-2 pb-3 pt-3 sm:gap-3 sm:px-6 sm:pt-4">
                {/* Rechts daneben schwebt der Knopf „Spielmenü“. */}
                <p className="flex h-11 items-center gap-2 pl-1 pr-36 font-bold leading-tight">
                    {myTeam && <TeamToken team={myTeam} size={18} letter={undefined} />}
                    {myTeam ? `${isChief ? 'Chef' : 'Ermittler'}, ${TEAM_NAMES[myTeam]}` : 'Du schaust zu'}
                </p>

                <div className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ${BAND[team]}`}>
                    <p role="status" className="min-w-0 flex-1 break-words font-bold leading-tight">
                        {clue && <span className="sr-only">Hinweis: {clue.word} {countText(clue.count)}. </span>}{status}
                    </p>
                    {seconds !== null && (
                        <p role="timer" className={`flex items-center gap-1 rounded-lg px-1.5 font-bold tabular-nums ${seconds <= 10 ? 'bg-white text-slate-900' : ''}`}>
                            <Timer size={16} aria-hidden /> {clock(seconds)}
                        </p>
                    )}
                    <div className="flex shrink-0 gap-1.5">
                        {TEAMS.map((t) => (
                            <span key={t} role="img" aria-label={`${TEAM_NAMES[t]}: noch ${round.left[t]} Karten`} className="flex min-h-8 items-center gap-1 rounded-lg bg-slate-900 px-2 font-bold tabular-nums">
                                <TeamToken team={t} size={14} letter={undefined} /> {round.left[t]}
                            </span>
                        ))}
                    </div>
                </div>

                {failed && <p role="alert" className="rounded-xl bg-amber-500/10 px-3 py-2 text-sm font-bold text-amber-300">Nicht gesendet. Prüf dein Netz und tipp noch einmal.</p>}

                {rescuing && (
                    <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-sm font-bold text-amber-300">
                        {clue ? 'Die Ermittler sind' : 'Der Chef ist'} nicht mehr im Spiel. Du übernimmst diesen Zug.
                    </p>
                )}

                {clue && (
                    <p className="break-words text-center font-display text-3xl font-extrabold">{clue.word} <span className="tabular-nums">{countText(clue.count)}</span></p>
                )}
                {!clue && acting && (
                    <ClueForm
                        key={turn}
                        expert={!!setup.expertClues}
                        problemOf={(word) => clueProblem(word, board, revealed)}
                        onSubmit={(word, count) => { send({ type: 'clue', turn, word, count, by: me, at: serverNowMs() }); }}
                    />
                )}

                <CodenamesBoard
                    board={board}
                    revealed={revealed}
                    showAll={isChief || (rescuing && !clue)}
                    fadeRevealed={isChief}
                    selected={selected && selection.card}
                    onSelect={acting && clue ? (card) => setSelection({ turn, card }) : undefined}
                    marks={shownMarks}
                    myMarks={myMarks}
                    onMark={acting && clue && !rescuing
                        ? (card) => onMark(myMarks.includes(card) ? myMarks.filter((c) => c !== card) : [...myMarks, card])
                        : undefined}
                />

                {acting && clue && (
                    <div className="sticky bottom-0 z-30 -mx-2 flex gap-2 bg-slate-900 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
                        <button
                            type="button"
                            disabled={!selected}
                            onClick={() => { send({ type: 'reveal', turn, card: selection.card, by: me, at: serverNowMs() }); }}
                            className="min-h-12 min-w-0 flex-1 break-words rounded-xl bg-green-700 px-3 font-bold text-white hover:bg-green-600 disabled:bg-slate-800 disabled:text-slate-300"
                        >
                            {selected ? `„${selected.word}“ aufdecken` : 'Karte antippen'}
                        </button>
                        <button type="button" disabled={mustGuess} onClick={() => { send({ type: 'end', turn, by: me, at: serverNowMs() }); }} className={`${SECONDARY} shrink-0`}>Zug beenden</button>
                    </div>
                )}

                {round.clues.length > 0 && <ClueHistory clues={round.clues} />}
            </div>
        </div>
    );
}

function ClueForm({ expert, problemOf, onSubmit }: { expert: boolean; problemOf: (word: string) => string | null; onSubmit: (word: string, count: number | null) => void }) {
    const [word, setWord] = useState('');
    const [count, setCount] = useState(1);
    const problem = problemOf(word);
    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (word.trim() && !problem) onSubmit(word.trim(), count === UNLIMITED ? null : count);
    };
    return (
        <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
            <input
                type="text" aria-label="Dein Hinweis" placeholder="Dein Hinweis" maxLength={MAX_CLUE} autoComplete="off" enterKeyHint="send"
                value={word} onChange={(e) => setWord(e.target.value)} className={`${FIELD} sm:flex-1`}
            />
            <Stepper label="Anzahl" value={count} min={expert ? 0 : 1} max={expert ? UNLIMITED : UNLIMITED - 1} onChange={setCount} text={count === UNLIMITED ? '∞' : count} />
            <button type="submit" disabled={!word.trim() || !!problem} className="min-h-11 flex-1 rounded-xl bg-green-700 px-5 font-bold text-white hover:bg-green-600 disabled:bg-slate-800 disabled:text-slate-400 sm:flex-none">Senden</button>
            {problem && <p role="alert" className="w-full text-sm font-bold text-amber-300">{problem}</p>}
        </form>
    );
}

function ClueHistory({ clues }: { clues: Round['clues'] }) {
    return (
        <section aria-label="Bisherige Hinweise" className="grid grid-cols-2 gap-2">
            {TEAMS.map((team) => (
                <ul key={team} aria-label={TEAM_NAMES[team]} className="min-w-0 space-y-1 rounded-2xl bg-slate-800 p-3 text-sm">
                    <li className="mb-1" aria-hidden><TeamToken team={team} size={14} letter={undefined} /></li>
                    {clues.filter((c) => c.team === team).map((c, i) => (
                        <li key={i} className="flex flex-wrap justify-between gap-x-2">
                            <span className="min-w-0 break-words font-bold">{c.word} {countText(c.count)}</span>
                            <span className="text-slate-300">{c.found} gefunden</span>
                        </li>
                    ))}
                </ul>
            ))}
        </section>
    );
}
