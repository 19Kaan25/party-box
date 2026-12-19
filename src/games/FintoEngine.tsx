import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Crown, Hourglass, RotateCcw, Send, Settings, SkipForward, Trophy } from 'lucide-react';
import { doc, updateDoc } from '../lib/firestoreBridge';
import { serverNowMs } from '../lib/supabase';
import { createRestartGameState } from '../constants/gameSetup';
import type { LegacyPatch, LobbyPlayer, LobbyView } from '../lib/legacyPatch';
import { rankOf, globalPointsFor } from './activityLogic';
import QUESTIONS from '../constants/fintoQuestions.json';
import {
    MAX_LIE, MIN_PLAYERS, ROUND_PRESETS, TIMEOUT_GRACE_MS, VOTE_SECONDS, WRITE_PRESETS,
    buildOptions, clampSeconds, drawQuestionIds, isTooClose, scoreRound,
    type Option, type Question,
} from './fintoLogic';

/**
 * Finto — Bluff-Quiz (Fibbage-Prinzip). Phasen SETUP -> WRITING -> VOTING -> REVEAL, danach die
 * nächste Runde oder RESULTS. Jeder erfindet eine Antwort, dann wählen alle aus Lügen + Wahrheit.
 *
 * Wie bei allen Engines bis zu den Supabase-Phasen 1–5: Logik im Client, Host-Autorität nur per
 * `if (!isHost)`, Lösung im Bundle, Lügen im Klartext im gameState (s. .claude/rules/finto.md).
 * Alle Phasenwechsel tragen `gameState.phase` und werden deshalb nicht optimistisch angezeigt.
 */

interface FintoState {
    phase: string;
    setup?: { rounds?: number; seconds?: string | number };
    restartVersion?: number;
    optedOut?: unknown;
    round: number;
    questionIds: string[];
    /** Schreibzeit dieser Partie in Sekunden. */
    seconds: number;
    endsAt: number;
    /** Spieler-id -> Lüge; '' = gepasst. */
    answers: Record<string, string>;
    /** Spieler-id -> Index in `options`. */
    votes: Record<string, number>;
    /** Einmal vom Host gemischt, damit alle dieselbe Reihenfolge sehen. */
    options: Option[];
    scores: Record<string, number>;
    lastPoints: Record<string, number>;
}
interface Props {
    lobby: LobbyView;
    user: { uid: string };
    isHost: boolean;
    db: unknown;
    updateLobbyStatus: (status: string | null, game?: string | null, extra?: LegacyPatch) => Promise<void>;
}

const POOL = QUESTIONS.questions as Question[];
const BY_ID = new Map(POOL.map((q) => [q.id, q]));
const GRADIENT = 'bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-400 hover:to-pink-400 disabled:from-slate-700 disabled:to-slate-700 disabled:text-slate-500 text-white font-bold py-3 rounded-xl transition-all flex items-center justify-center gap-2';

export default function FintoEngine({ lobby, user, isHost, db, updateLobbyStatus }: Props) {
    const { players, id: lobbyCode } = lobby;
    const gs = lobby.gameState as unknown as Partial<FintoState>;
    const me = user.uid;

    // ---- Alle Hooks ganz oben, vor jedem phasenabhängigen return ----
    const [now, setNow] = useState(() => serverNowMs());
    // Der Entwurf trägt seine Runde mit sich: beim Rundenwechsel ist das Feld von selbst leer.
    const [draft, setDraft] = useState({ round: -1, text: '', rejected: false });
    const advancedRef = useRef('');

    const timed = gs.phase === 'WRITING' || gs.phase === 'VOTING';
    useEffect(() => {
        if (!timed) return;
        const timer = setInterval(() => setNow(serverNowMs()), 250);
        return () => clearInterval(timer);
    }, [timed]);

    const round = gs.round ?? 0;
    const questionIds = gs.questionIds ?? [];
    const question = BY_ID.get(questionIds[round] ?? '');
    const answers = gs.answers ?? {};
    const votes = gs.votes ?? {};
    const options = gs.options ?? [];
    const scores = gs.scores ?? {};
    const endsAt = gs.endsAt ?? 0;
    const playerIds = players.map((p) => p.id);
    const isLast = round + 1 >= questionIds.length;

    const ref = () => doc(db, 'lobbies', lobbyCode);
    const write = (patch: LegacyPatch) => updateDoc(ref(), patch);
    const nameOf = (id: string) => players.find((p) => p.id === id)?.name || 'Weg';

    const wrote = (id: string) => answers[id] !== undefined;
    const voted = (id: string) => votes[id] !== undefined;
    const everyoneWrote = players.length > 0 && players.every((p) => wrote(p.id));
    const everyoneVoted = players.length > 0 && players.every((p) => voted(p.id));

    // ---- Aktionen (Host) ----

    const toVoting = () => {
        if (!isHost || !question) return;
        const active = Object.fromEntries(Object.entries(answers).filter(([id]) => playerIds.includes(id)));
        write({
            'gameState.phase': 'VOTING',
            'gameState.options': buildOptions(active, question),
            'gameState.votes': {},
            'gameState.endsAt': serverNowMs() + VOTE_SECONDS * 1000,
        });
    };

    const toReveal = () => {
        if (!isHost) return;
        const delta = scoreRound(options, votes, playerIds);
        const next = { ...scores };
        Object.entries(delta).forEach(([id, n]) => { next[id] = (next[id] || 0) + n; });
        write({ 'gameState.phase': 'REVEAL', 'gameState.scores': next, 'gameState.lastPoints': delta });
    };

    const nextRound = () => {
        if (!isHost) return;
        if (isLast) {
            write({ 'gameState.phase': 'RESULTS' });
            return;
        }
        write({
            'gameState.phase': 'WRITING',
            'gameState.round': round + 1,
            'gameState.answers': {},
            'gameState.votes': {},
            'gameState.options': [],
            'gameState.endsAt': serverNowMs() + (gs.seconds ?? 60) * 1000,
        });
    };

    // Host schaltet weiter, sobald alle fertig sind oder die Zeit samt Puffer um ist.
    // Ref-Riegel pro Phase+Runde: der Phasenwechsel kommt erst mit dem Refetch an.
    useEffect(() => {
        if (!isHost || !timed) return;
        const marker = `${gs.phase}-${round}`;
        if (advancedRef.current === marker) return;
        const expired = now >= endsAt + TIMEOUT_GRACE_MS;
        if (gs.phase === 'WRITING' && (everyoneWrote || expired)) {
            advancedRef.current = marker;
            toVoting();
        } else if (gs.phase === 'VOTING' && (everyoneVoted || expired)) {
            advancedRef.current = marker;
            toReveal();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isHost, timed, gs.phase, round, now, endsAt, everyoneWrote, everyoneVoted]);

    const startGame = () => {
        if (!isHost) return;
        const seconds = clampSeconds(gs.setup?.seconds);
        const state: FintoState = {
            phase: 'WRITING',
            setup: gs.setup,                 // überlebt „Nochmal“
            restartVersion: gs.restartVersion,
            optedOut: gs.optedOut,
            round: 0,
            questionIds: drawQuestionIds(POOL.map((q) => q.id), gs.setup?.rounds ?? ROUND_PRESETS[0]),
            seconds,
            endsAt: serverNowMs() + seconds * 1000,
            answers: {},
            votes: {},
            options: [],
            scores: {},
            lastPoints: {},
        };
        write({ gameState: state });
    };

    const finishGame = async (again = false) => {
        const values = players.map((p) => scores[p.id] || 0);
        const points: LegacyPatch = lobby.settings?.globalLeaderboard ? {
            players: players.map((p) => ({ ...p, globalScore: (p.globalScore ?? 0) + globalPointsFor(rankOf(scores[p.id] || 0, values)) })),
        } : {};
        if (again) {
            await updateLobbyStatus(null, null, { ...points, gameState: createRestartGameState('FINTO', gs) });
            return;
        }
        // ACHTUNG: status 'LOBBY_WAITING' verwirft alle gameState-Keys desselben Patches.
        await updateLobbyStatus('LOBBY_WAITING', null, { ...points, gameState: {} });
    };

    // ---- Aktionen (alle) ----

    const submitLie = (text: string) => {
        if (gs.phase !== 'WRITING' || wrote(me) || !question) return;
        const lie = text.trim().slice(0, MAX_LIE);
        if (lie && isTooClose(lie, question)) {
            setDraft({ round, text, rejected: true });
            return;
        }
        write({ [`gameState.answers.${me}`]: lie });
    };

    const castVote = (index: number) => {
        if (gs.phase !== 'VOTING' || voted(me) || options[index]?.authors.includes(me)) return;
        write({ [`gameState.votes.${me}`]: index });
    };

    // ---- Phasen ----

    const secondsLeft = Math.max(0, Math.ceil((endsAt - now) / 1000));
    const header = (label: string) => (
        <div className="flex items-center justify-between text-sm text-slate-500 font-mono mb-4">
            <span>Runde {round + 1} von {questionIds.length} · {label}</span>
            <span className={`text-lg font-bold ${secondsLeft <= 10 ? 'text-red-400' : 'text-slate-300'}`}>{secondsLeft}s</span>
        </div>
    );
    const questionCard = question && (
        <div className="bg-slate-800 rounded-3xl p-6 sm:p-8 border border-slate-700 shadow-xl mb-6">
            <p className="text-xl sm:text-2xl font-bold leading-relaxed">{question.question}</p>
        </div>
    );
    const skipButton = (label: string, onClick: () => void) => isHost && (
        <button onClick={onClick} className="w-full mt-4 text-sm text-slate-400 hover:text-white py-2 flex items-center justify-center gap-2">
            <SkipForward size={14} /> {label}
        </button>
    );

    if (gs.phase === 'SETUP') {
        const rounds = gs.setup?.rounds ?? ROUND_PRESETS[0];
        const secondsText = String(gs.setup?.seconds ?? 60);
        const setSetup = (key: string, value: unknown) => { if (isHost) write({ [`gameState.setup.${key}`]: value }); };
        const chip = (active: boolean) => `flex-1 py-3 rounded-xl border font-bold transition-all ${active
            ? 'bg-pink-600 border-pink-500 text-white'
            : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'}`;

        return (
            <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center p-4 sm:p-6">
                <h2 className="text-4xl font-bold mb-2 text-pink-400 mt-12 text-center">Finto</h2>
                <p className="text-slate-400 mb-8 text-center max-w-md">
                    Erfinde eine Antwort, die echt klingt. Dann sucht jeder die Wahrheit zwischen euren Lügen.
                </p>
                {!isHost && <p className="text-slate-500 text-sm mb-4">Live-Ansicht – der Host nimmt die Einstellungen vor.</p>}

                <fieldset disabled={!isHost} className={`w-full max-w-md ${!isHost ? 'opacity-60' : ''}`}>
                    <div className="bg-slate-800 rounded-3xl p-6 border border-slate-700 shadow-xl space-y-5">
                        <h3 className="text-xl font-bold flex items-center gap-2">
                            <Settings size={20} className="text-indigo-400" /> Spieleinstellungen
                        </h3>
                        <div>
                            <p className="text-sm font-medium text-slate-400 mb-2">Runden</p>
                            <div className="flex gap-2">
                                {ROUND_PRESETS.map((n) => (
                                    <button key={n} onClick={() => setSetup('rounds', n)} className={chip(rounds === n)}>{n}</button>
                                ))}
                            </div>
                        </div>
                        <div>
                            <p className="text-sm font-medium text-slate-400 mb-2">Zeit zum Schreiben</p>
                            <div className="flex gap-2 mb-2">
                                {WRITE_PRESETS.map((s) => (
                                    <button key={s} onClick={() => setSetup('seconds', s)} className={chip(clampSeconds(secondsText) === s)}>{s}s</button>
                                ))}
                            </div>
                            <label className="flex items-center gap-3 text-sm text-slate-400">
                                Eigene Dauer
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    value={secondsText}
                                    onChange={(e) => setSetup('seconds', e.target.value.replace(/\D/g, ''))}
                                    className="w-24 bg-slate-900 border border-slate-600 rounded-xl px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-pink-500"
                                />
                                Sekunden (5–300)
                            </label>
                        </div>
                        <p className="text-xs text-slate-500">Abstimmen: {VOTE_SECONDS} Sekunden. Punkte: +2 pro Mitspieler, der auf deine Lüge reinfällt, +1 für die richtige Antwort.</p>

                        {players.length < MIN_PLAYERS && (
                            <p className="text-sm text-amber-400">Ihr braucht mindestens {MIN_PLAYERS} Spieler.</p>
                        )}
                        <button onClick={startGame} disabled={players.length < MIN_PLAYERS} className={`w-full ${GRADIENT}`}>
                            <ArrowRight size={18} /> Spiel starten
                        </button>
                    </div>
                </fieldset>
            </div>
        );
    }

    if (gs.phase === 'WRITING') {
        const text = draft.round === round ? draft.text : '';
        const rejected = draft.round === round && draft.rejected;
        const mine = answers[me];

        return (
            <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center p-4 sm:p-6">
                <div className="w-full max-w-2xl mt-16">
                    {header('Lüge erfinden')}
                    {questionCard}

                    {mine !== undefined ? (
                        <div className="bg-slate-800 rounded-2xl p-5 border border-green-500/30 text-center mb-4">
                            <p className="text-green-400 font-bold flex items-center justify-center gap-2">
                                <Check size={18} /> {mine ? 'Abgeschickt' : 'Gepasst'}
                            </p>
                            {mine && <p className="text-slate-300 italic mt-2">„{mine}“</p>}
                        </div>
                    ) : (
                        <div className="bg-slate-800 rounded-2xl p-5 border border-slate-700 mb-4">
                            <input
                                value={text}
                                onChange={(e) => setDraft({ round, text: e.target.value, rejected: false })}
                                onKeyDown={(e) => { if (e.key === 'Enter' && text.trim()) submitLie(text); }}
                                maxLength={MAX_LIE}
                                autoFocus
                                aria-label="Deine Lüge"
                                placeholder="Deine erfundene Antwort…"
                                className="w-full bg-slate-900 border border-slate-600 rounded-xl px-4 py-4 text-lg text-white focus:outline-none focus:ring-2 focus:ring-pink-500 mb-2"
                            />
                            <p className="text-xs text-slate-500 text-right mb-3">{text.length}/{MAX_LIE}</p>
                            {rejected && (
                                <p role="alert" className="text-sm text-amber-400 mb-3">Das ist zu nah an der echten Antwort, versuch eine andere.</p>
                            )}
                            <button onClick={() => submitLie(text)} disabled={!text.trim()} className={`w-full ${GRADIENT}`}>
                                <Send size={16} /> Abschicken
                            </button>
                            <button onClick={() => submitLie('')} className="w-full mt-2 text-sm text-slate-400 hover:text-white py-2">
                                Mir fällt nichts ein (passen)
                            </button>
                        </div>
                    )}

                    <Waiting players={players} done={wrote} label="geschrieben" />
                    {skipButton('Zur Abstimmung (ohne die Fehlenden)', toVoting)}
                </div>
            </div>
        );
    }

    if (gs.phase === 'VOTING') {
        const myVote = votes[me];
        return (
            <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center p-4 sm:p-6">
                <div className="w-full max-w-2xl mt-16">
                    {header('Was ist wahr?')}
                    {questionCard}

                    <div className="space-y-3 mb-6">
                        {options.map((o, i) => {
                            const own = o.authors.includes(me);
                            const chosen = myVote === i;
                            return (
                                <button
                                    key={i}
                                    onClick={() => castVote(i)}
                                    disabled={own || myVote !== undefined}
                                    className={`w-full text-left rounded-2xl p-5 border text-lg font-bold transition-all ${chosen
                                        ? 'bg-pink-500/20 border-pink-500 text-white'
                                        : own
                                            ? 'bg-slate-900/40 border-slate-700/50 text-slate-500 cursor-not-allowed'
                                            : myVote !== undefined
                                                ? 'bg-slate-800 border-slate-700 text-slate-400'
                                                : 'bg-slate-800 border-slate-700 text-slate-100 hover:border-pink-500/50 hover:bg-slate-700'}`}
                                >
                                    {o.text}
                                    {own && <span className="block text-xs font-normal mt-1">deine Lüge</span>}
                                </button>
                            );
                        })}
                    </div>

                    <Waiting players={players} done={voted} label="abgestimmt" />
                    {skipButton('Auflösen (ohne die Fehlenden)', toReveal)}
                </div>
            </div>
        );
    }

    if (gs.phase === 'REVEAL') {
        const votersOf = (i: number) => Object.entries(votes).filter(([v, idx]) => idx === i && playerIds.includes(v)).map(([v]) => nameOf(v));
        const truthIndex = options.findIndex((o) => o.truth);
        const lastPoints = gs.lastPoints ?? {};
        const ranked = [...players].sort((a, b) => (scores[b.id] || 0) - (scores[a.id] || 0));
        const values = players.map((p) => scores[p.id] || 0);

        return (
            <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center p-4 sm:p-6">
                <div className="w-full max-w-2xl mt-16">
                    <p className="text-center text-slate-400 mb-6">{question?.question}</p>

                    <div className="space-y-3 mb-4">
                        {options.map((o, i) => !o.truth && (
                            <div key={i} className="rounded-2xl p-4 border bg-slate-800 border-slate-700">
                                <p className="font-bold text-slate-100">„{o.text}“</p>
                                <p className="text-xs text-slate-500 mt-1">gelogen von {o.authors.map(nameOf).join(', ')}</p>
                                <p className="text-sm text-pink-300 mt-1">
                                    {votersOf(i).length ? `Reingefallen: ${votersOf(i).join(', ')}` : 'Niemand ist reingefallen'}
                                </p>
                            </div>
                        ))}
                    </div>

                    <div className="rounded-2xl p-5 border bg-green-500/10 border-green-500/40 mb-6">
                        <p className="text-xs font-bold text-green-400 uppercase tracking-wide mb-1">Die Wahrheit</p>
                        <p className="text-2xl font-black text-white">{question?.answer}</p>
                        <p className="text-sm text-slate-300 mt-2">{question?.explanation}</p>
                        <p className="text-sm text-green-300 mt-2">
                            {votersOf(truthIndex).length ? `Richtig: ${votersOf(truthIndex).join(', ')}` : 'Niemand lag richtig'}
                        </p>
                    </div>

                    <div className="bg-slate-800 rounded-2xl p-4 border border-slate-700 mb-6">
                        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-3">Punkte</h4>
                        <div className="space-y-1.5">
                            {ranked.map((p) => (
                                <div key={p.id} className="flex justify-between text-sm">
                                    <span className="text-slate-300">{rankOf(scores[p.id] || 0, values)}. {p.name}</span>
                                    <span className="font-mono text-slate-400">
                                        {lastPoints[p.id] ? <span className="text-green-400 mr-2">+{lastPoints[p.id]}</span> : null}
                                        {scores[p.id] || 0}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {isHost ? (
                        <button onClick={nextRound} className={`w-full ${GRADIENT}`}>
                            {isLast ? 'Zum Endergebnis' : 'Weiter'} <ArrowRight size={18} />
                        </button>
                    ) : (
                        <p className="text-center text-slate-500 text-sm animate-pulse">Warten auf den Partyleiter…</p>
                    )}
                </div>
            </div>
        );
    }

    if (gs.phase === 'RESULTS') {
        const values = players.map((p) => scores[p.id] || 0);
        const ranked = [...players].sort((a, b) => (scores[b.id] || 0) - (scores[a.id] || 0));
        return (
            <div className="min-h-screen bg-slate-900 text-white p-4 sm:p-8">
                <div className="max-w-2xl mx-auto flex flex-col items-center">
                    <h2 className="text-4xl sm:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-400 to-orange-500 mb-8 tracking-wider uppercase mt-10">
                        Endergebnis
                    </h2>
                    <div className="w-full bg-slate-800 rounded-3xl p-5 sm:p-8 border border-slate-700 shadow-2xl mb-6 space-y-3">
                        {ranked.map((p) => {
                            const rank = rankOf(scores[p.id] || 0, values);
                            return (
                                <div key={p.id} className={`flex items-center gap-3 rounded-2xl p-4 border ${rank === 1 ? 'bg-yellow-500/10 border-yellow-500/40' : 'bg-slate-900/50 border-slate-700'}`}>
                                    <span className={`text-2xl font-black w-7 shrink-0 ${rank === 1 ? 'text-yellow-400' : 'text-slate-500'}`}>{rank}</span>
                                    {rank === 1 && <Crown size={20} className="text-yellow-400 shrink-0" />}
                                    <span className="font-bold text-slate-100 min-w-0 flex-1 truncate">{p.name}</span>
                                    <span className="font-mono text-xl text-pink-400 shrink-0">{scores[p.id] || 0}</span>
                                </div>
                            );
                        })}
                    </div>
                    {isHost ? (
                        <div className="w-full max-w-sm space-y-2">
                            <button onClick={() => finishGame(true)} className={`w-full ${GRADIENT}`}>
                                <RotateCcw size={18} /> Nochmal
                            </button>
                            <button onClick={() => finishGame()} className="w-full bg-slate-800 border border-slate-600 text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2">
                                <Trophy size={18} /> Zurück zur Lobby
                            </button>
                        </div>
                    ) : (
                        <p className="text-slate-500 text-sm animate-pulse">Warten auf den Partyleiter…</p>
                    )}
                </div>
            </div>
        );
    }

    return null;
}

/** Wer ist schon fertig, wer fehlt noch: alle Spieler als Chips. */
function Waiting({ players, done, label }: { players: LobbyPlayer[]; done: (id: string) => boolean; label: string }) {
    const count = players.filter((p) => done(p.id)).length;
    return (
        <div className="bg-slate-800/60 rounded-2xl p-4 border border-slate-700">
            <p className="text-xs text-slate-400 mb-3">{count} von {players.length} haben {label}</p>
            <ul className="flex flex-wrap gap-2">
                {players.map((p) => (
                    <li
                        key={p.id}
                        className={`px-3 py-1.5 rounded-full text-sm flex items-center gap-1.5 border ${done(p.id)
                            ? 'bg-green-500/10 border-green-500/30 text-green-300'
                            : 'bg-slate-900 border-slate-700 text-slate-300'}`}
                    >
                        {done(p.id) ? <Check size={14} aria-label="fertig" /> : <Hourglass size={14} className="animate-pulse" aria-label="noch nicht fertig" />}
                        {p.name}
                    </li>
                ))}
            </ul>
        </div>
    );
}
