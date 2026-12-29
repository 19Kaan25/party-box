import { useEffect, useRef, useState } from 'react';
import { Crown, Trophy, RotateCcw, Hourglass, Flag, ArrowRight, Eye, Mic, X } from 'lucide-react';
import { doc, updateDoc, arrayUnion } from '../lib/firestoreBridge';
import { serverNowMs } from '../lib/supabase';
import { createRestartGameState } from '../constants/gameSetup';
import type { LegacyPatch, LobbyView } from '../lib/legacyPatch';
import { shuffled, rankOf, globalPointsFor } from './activityLogic';
import { TEAM_INFO, rememberWord, seenWords } from './activityUi';
import { TeamToken } from './ActivityBoard';
import JeopardySetup from './JeopardySetup';
import JeopardyTv from './JeopardyTv';
import { DevicePanel } from './JeopardyDevices';
import { Solution, RulingButtons, ShoutButtons, SkipClueButton, ScoreEditor, TeamsButton } from './JeopardyModerator';
import { useWakeLock } from '../hooks/useWakeLock';
import {
    CATEGORIES, POINTS, READ_DELAY_MS, SHOUT_WINDOW_MS, STEAL_ANSWER_MS, STEAL_JUDGE_MS, STEAL_WINDOW_MS, TIMEOUT_GRACE_MS,
    activeBuzzer, buildBoard, buzzerGaps, contestantsOf, cellKey, clampWager, isBoardDone, judge, judgeFor, maxWager, nextPicker, teamsLeftAfter, timeoutAction, windowEnd,
    type Board, type Mode, type Devices, type Setup, type Stage, type Steal,
} from './jeopardyLogic';

/**
 * Jeopardy — Phasen SETUP -> PLAYING -> END. In PLAYING ist `clue` null (Brett, jemand wählt)
 * oder eine offene Frage mit Stufe WAGER (Daily-Double-Einsatz) -> ANSWER (Team am Zug,
 * Antwortzeit) -> OPEN (Buzzer bzw. Abstauben) -> REVEAL (Lösung, „Weiter“).
 *
 * Schreibrechte (keine Transaktionen!):
 *  - Feld wählen: das Team am Zug oder der Moderator.
 *  - Buzzern: nur `buzz.{n}` per arrayUnion, n = Nummer der Frage. Ein später Buzz trifft
 *    so nie die nächste Frage; die Reihenfolge im Array ist die Ankunft beim Server.
 *  - Werten: genau eine Person (`judgeFor`): Moderator, sonst Host, sonst jemand aus dem
 *    nächsten Team. Punkte werden als absolute Werte geschrieben.
 *  - Zeitablauf, „Weiter“, Auflösen, Beenden: Moderator und Host. Das Team am Zug wertet auch
 *    nach Ablauf nur der Wertende; beim Buzzern läuft die Zeit erst nach TIMEOUT_GRACE_MS ab.
 * Auf dem Fernseher (`cfg.tv`): Das Fernseher-Handy zeigt nur an (JeopardyTv), alles andere macht
 * das Moderator-Handy (`moderatorId` ist hier ein Gerät, sein Besitzer kann mitspielen). Beim
 * Reinrufen trägt es das Team selbst in `buzz.{n}` ein. Mitspieler können Gäste ohne uid sein.
 * Alle Wechsel der Frage-Stufe tragen `gameState.phase` mit (nicht optimistisch, isSyncedMoment).
 */

/** names: alle Mitspieler, auch Gäste und wer die Lobby verlassen hat. */
interface TvCfg { deviceId: string; steal: Steal; handOver: boolean; names: Record<string, string> }
interface Cfg { mode: Mode; seconds: number; dailyDouble: boolean; negative: boolean; moderatorId: string | null; solo: boolean; tv?: TvCfg }
interface ClueState {
    n: number;
    cell: string;
    stage: Stage;
    /** Team am Zug bzw. beim Daily Double das wählende Team. */
    team: string;
    openAt: number;
    endsAt: number;
    /** Teams, die bei dieser Frage schon geantwortet haben. */
    tried: string[];
    /** Teams, deren Wertender ohne Moderator die Lösung angesehen hat: dürfen nicht mehr buzzern. */
    peek?: string[];
    wager?: number | null;
    winner?: string | null;
    log?: { team: string; delta: number }[];
}
interface PlayState {
    phase: string;
    setup?: Partial<Setup>;
    restartVersion?: number;
    optedOut?: unknown;
    cfg: Cfg;
    members: Record<string, string[]>;
    order: string[];
    scores: Record<string, number>;
    board: Board;
    used: Record<string, { team: string | null }>;
    picker: string;
    clue: ClueState | null;
    buzz?: Record<string, string[]>;
    /** Antwortzeit beim Abstauben; key = `Fragennummer:Seite`, ein alter Eintrag passt also nie. */
    answerBy?: { key: string; endsAt: number } | null;
    n: number;
}
interface Props {
    lobby: LobbyView;
    user: { uid: string };
    isHost: boolean;
    db: unknown;
    updateLobbyStatus: (status: string | null, game?: string | null, extra?: LegacyPatch) => Promise<void>;
}

const TEAMS = TEAM_INFO as Record<string, { label: string; text: string; bg: string; ring: string }>;
/** Gedächtnis pro Gerät (localStorage): gezeigte Fragen, damit die nächste Partie andere zieht. */
const SEEN_KEY = 'jeopardy-seen-v1';
const SEEN_LIMIT = 2000; // weit über der Zahl der Fragen: buildBoard braucht das Alter jeder einzelnen
const vibrate = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* nicht überall erlaubt */ } };
const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

export default function JeopardyEngine({ lobby, user, isHost, db, updateLobbyStatus }: Props) {
    const { players, id: lobbyCode } = lobby;
    const gs = lobby.gameState as unknown as Partial<PlayState>;
    const me = user.uid;

    // ---- Alle Hooks ganz oben, vor jedem phasenabhängigen return ----
    const [now, setNow] = useState(() => serverNowMs());
    const [wagerText, setWagerText] = useState('');
    const [shownTeam, setShownTeam] = useState<string | null>(null);
    const expiredRef = useRef('');
    const clockRef = useRef('');

    const playing = gs.phase === 'PLAYING';
    const clue = playing ? gs.clue ?? null : null;
    const timed = !!clue && (clue.stage === 'ANSWER' || clue.stage === 'OPEN');
    useEffect(() => {
        if (!timed) return;
        const timer = setInterval(() => setNow(serverNowMs()), 250);
        return () => clearInterval(timer);
    }, [timed]);

    const cfg: Cfg = gs.cfg ?? { mode: 'TURNS', seconds: 30, dailyDouble: false, negative: true, moderatorId: null, solo: true };
    const members = gs.members ?? {};
    const order = gs.order ?? [];
    const scores = gs.scores ?? {};
    const board = gs.board ?? { cats: [], ids: [], dd: null };
    const used = gs.used ?? {};
    const picker = gs.picker ?? order[0];

    const ref = () => doc(db, 'lobbies', lobbyCode);
    const write = (patch: LegacyPatch) => updateDoc(ref(), patch);
    /** Gemeinsamer Moment: mit gameState.phase, damit niemand ihn früher sieht. */
    const writeSynced = (patch: LegacyPatch) => updateDoc(ref(), { 'gameState.phase': 'PLAYING', ...patch });

    const tv = cfg.tv ?? null;
    const isTv = !!tv && tv.deviceId === me;
    const nameOf = (id: string) => players.find((p) => p.id === id)?.name || tv?.names[id] || 'Weg';
    /** Auch die Seite selbst (`red`) zählt: So trägt der Moderator beim Reinrufen ein Team ein. */
    const teamOf = (id: string) => Object.keys(members).find((k) => k === id || members[k].includes(id)) ?? null;
    const sideName = (k: string) => (cfg.solo ? nameOf(k) : `Team ${TEAMS[k]?.label ?? '?'}`);
    const sideText = (k: string) => (cfg.solo ? 'text-amber-300' : TEAMS[k]?.text ?? '');
    /** Kräftige Teamfarbe für Banner; im Modus „Jeder gegen jeden“ einheitlich Amber. */
    const sideBg = (k: string) => (cfg.solo ? 'bg-amber-600' : TEAMS[k]?.bg ?? 'bg-slate-700');
    const sideRing = (k: string) => (cfg.solo ? 'border-amber-400' : TEAMS[k]?.ring ?? 'border-slate-600');
    /** Form + Farbe des Teams (auch ohne Farbsehen unterscheidbar); bei „Jeder gegen jeden“ keine. */
    const token = (k: string, size = 18) => (cfg.solo ? null : <TeamToken team={k} size={size} letter={undefined} />);
    const isModerator = !!cfg.moderatorId && cfg.moderatorId === me;
    // Fernseher- und Moderator-Handy sind Geräte der Runde, auch wenn ihr Besitzer mitspielt.
    const myTeam = tv && (isTv || isModerator) ? null : teamOf(me);
    useWakeLock(playing && !!tv && (isTv || isModerator));
    const isController = isModerator || isHost;
    // Zu zweit mit wanderndem Handy kennt der einzige Gegner die Lösung: dann gibt es kein Abstauben.
    const steal: Steal | null = !tv ? null : cfg.solo && tv.handOver && order.length < 3 ? 'NONE' : tv.steal;
    /** Seiten ohne (noch vorhandenes) Buzzer-Handy; für sie trägt der Moderator ein. */
    const phoneless = tv ? buzzerGaps({ sides: members, playerIds: players.map((p) => p.id), tvId: tv.deviceId, moderatorId: cfg.moderatorId }) : [];
    /** Das Moderator-Handy gehört einem Mitspieler, auch wenn er für einen festen Moderator eingesprungen ist. */
    const sharedPhone = !!tv && isModerator && (tv.handOver || !!teamOf(me));
    const deviceMissing = !!tv && ![tv.deviceId, cfg.moderatorId].every((id) => players.some((p) => p.id === id));
    const catName = (ci: number) => CATEGORIES.find((c) => c.id === board.cats[ci])?.name ?? '?';

    // ---- Die offene Frage ----
    const [ci, pi] = clue ? clue.cell.split('-').map(Number) : [0, 0];
    const clueCat = clue ? CATEGORIES.find((c) => c.id === board.cats[ci]) ?? null : null;
    const clueData = clueCat?.questions.find((q) => q.id === board.ids?.[ci]?.[pi]) ?? null;
    const value = POINTS[pi];
    useEffect(() => rememberWord(clueData?.id, SEEN_KEY, SEEN_LIMIT), [clueData?.id]);
    const excluded = clue ? [...clue.tried, ...(clue.peek || [])] : [];
    const buzzes = clue ? gs.buzz?.[clue.n] : undefined;
    const active = clue?.stage === 'OPEN' ? activeBuzzer(buzzes, teamOf, excluded) : null;
    const answering = clue?.stage === 'ANSWER' ? clue.team : active?.team ?? null;
    const judgeId = answering ? judgeFor({ moderatorId: cfg.moderatorId, hostId: lobby.hostId, members, order, answering }) : null;
    const isJudge = !!judgeId && judgeId === me;
    // Abstauben („Der Reihe nach“): 8 s ab dem Buzz. Im Modus „Buzzer“ gibt es diese Uhr nicht.
    const stealKey = clue && active && cfg.mode === 'TURNS' ? `${clue.n}:${active.team}` : '';
    const stealEndsAt = stealKey && gs.answerBy?.key === stealKey ? gs.answerBy.endsAt : null;
    /** Ende der laufenden Uhr; null = gebuzzert, aber (noch) ohne Uhr. */
    const deadline = !clue ? null : active ? stealEndsAt : clue.endsAt;
    const lastRuling = stealEndsAt !== null ? stealEndsAt + STEAL_JUDGE_MS : Infinity;
    /** Team am Zug: Bei 0 entscheidet der Wertende, ob die Antwort noch rechtzeitig kam. */
    const timeUp = clue?.stage === 'ANSWER' && now >= clue.endsAt;

    // ---- Aktionen ----

    const applyRuling = (correct: boolean) => {
        if (!clue || !answering || (clue.stage !== 'ANSWER' && clue.stage !== 'OPEN')) return;
        const tried = [...clue.tried, answering];
        const gone = [...tried, ...(clue.peek || [])];
        const t = serverNowMs();
        const shouting = steal === 'SHOUT'; // jede falsche Antwort öffnet das Fenster neu
        const teamsLeft = steal === 'NONE' ? 0 : teamsLeftAfter({
            mode: cfg.mode, stage: clue.stage, windowOpen: shouting || t < clue.endsAt, order, out: gone, nextQueued: activeBuzzer(buzzes, teamOf, gone),
        });
        const out = judge({
            mode: cfg.mode, stage: clue.stage, negative: cfg.negative, value, team: answering, teamsLeft, wager: clue.wager ?? undefined,
        }, correct);
        const patch: LegacyPatch = {
            [`gameState.scores.${answering}`]: (scores[answering] || 0) + out.delta,
            'gameState.clue.log': [...(clue.log || []), { team: answering, delta: out.delta }],
            'gameState.clue.tried': tried,
        };
        if (out.next === 'OPEN' && teamsLeft > 0) {
            const keep = cfg.mode === 'TURNS' && clue.stage === 'OPEN'; // Abstauben: Reihenfolge läuft weiter, beim Buzzern auch das Fenster
            Object.assign(patch, {
                'gameState.clue.stage': 'OPEN',
                'gameState.clue.openAt': keep ? clue.openAt : t,
                'gameState.clue.endsAt': windowEnd({ mode: cfg.mode, stage: clue.stage, now: t, endsAt: clue.endsAt, seconds: cfg.seconds, stealMs: shouting ? SHOUT_WINDOW_MS : STEAL_WINDOW_MS, restarts: shouting }),
            });
        } else {
            Object.assign(patch, { 'gameState.clue.stage': 'REVEAL', 'gameState.clue.winner': correct ? answering : null });
        }
        writeSynced(patch);
    };

    // ---- Antwortzeit beim Abstauben starten: nur der Wertende, damit alle dieselbe Uhr sehen ----
    useEffect(() => {
        if (!stealKey) clockRef.current = '';
        if (!stealKey || !isJudge || stealEndsAt !== null || clockRef.current === stealKey) return;
        clockRef.current = stealKey;
        writeSynced({ 'gameState.answerBy': { key: stealKey, endsAt: serverNowMs() + STEAL_ANSWER_MS } });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [stealKey, isJudge, stealEndsAt]);

    // ---- Zeitablauf: Moderator und Host (gleicher Stand -> gleicher, idempotenter Patch) ----
    useEffect(() => {
        if (!clue || !isController || (clue.stage !== 'ANSWER' && clue.stage !== 'OPEN')) return;
        if (deadline === null || now < deadline + TIMEOUT_GRACE_MS + (active ? STEAL_JUDGE_MS : 0)) return;
        const key = `${clue.n}:${clue.stage}:${deadline}`;
        const action = timeoutAction(clue.stage, !!active);
        if (!action || expiredRef.current === key) return;
        expiredRef.current = key;
        if (action === 'WRONG') applyRuling(false);
        else writeSynced({ 'gameState.clue.stage': 'REVEAL', 'gameState.clue.winner': null });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [now, clue?.n, clue?.stage, deadline, !!active, isController]);

    const startGame = async (setup: Setup) => {
        if (!isHost) return;
        const contestants = contestantsOf(setup, players);
        const sides: Record<string, string[]> = setup.play === 'SOLO'
            ? Object.fromEntries(contestants.map((p) => [p.id, [p.id]]))
            : Object.fromEntries(Object.entries(setup.teams).filter(([, m]) => m.length > 0));
        // Am Fernseher legt der Host die Reihenfolge der Einzelspieler in der Liste fest.
        const keys: string[] = setup.tv && setup.play === 'SOLO' ? Object.keys(sides) : shuffled(Object.keys(sides));
        const state: PlayState = {
            phase: 'PLAYING',
            setup: gs.setup,                 // Rohwerte, überleben „Nochmal“
            restartVersion: gs.restartVersion,
            optedOut: gs.optedOut,
            cfg: {
                mode: setup.mode, seconds: setup.seconds, dailyDouble: setup.dailyDouble, negative: setup.negative,
                moderatorId: setup.moderatorId, solo: setup.play === 'SOLO',
                ...(setup.tv && setup.tvId && {
                    tv: { deviceId: setup.tvId, steal: setup.steal, handOver: setup.handOver, names: Object.fromEntries(contestants.map((p) => [p.id, p.name])) },
                }),
            },
            members: sides,
            order: keys,
            scores: Object.fromEntries(keys.map((k) => [k, 0])),
            board: buildBoard(CATEGORIES, setup.categories, setup.dailyDouble, Math.random, [...seenWords(SEEN_KEY)]),
            used: {},
            picker: keys[0],
            clue: null,
            buzz: {},
            n: 0,
        };
        await updateDoc(ref(), { gameState: state });
    };

    const canPick = playing && !clue && (isModerator || (!tv && !!myTeam && myTeam === picker));
    const pick = (cIdx: number, pIdx: number) => {
        const cell = cellKey(cIdx, pIdx);
        if (!canPick || used[cell]) return;
        const dd = cell === board.dd;
        const stage: Stage = dd ? 'WAGER' : cfg.mode === 'TURNS' ? 'ANSWER' : 'OPEN';
        const openAt = serverNowMs() + (stage === 'OPEN' ? READ_DELAY_MS : 0);
        const n = (gs.n || 0) + 1;
        writeSynced({
            'gameState.n': n,
            'gameState.clue': { n, cell, stage, team: picker, openAt, endsAt: openAt + cfg.seconds * 1000, tried: [], peek: [], wager: null, winner: null, log: [] },
        });
    };

    const canWager = clue?.stage === 'WAGER' && (isModerator || myTeam === clue.team);
    const submitWager = () => {
        if (!clue || !canWager) return;
        const t = serverNowMs();
        writeSynced({
            'gameState.clue.wager': clampWager(Number(wagerText), scores[clue.team] || 0),
            'gameState.clue.stage': 'ANSWER',
            'gameState.clue.openAt': t,
            'gameState.clue.endsAt': t + cfg.seconds * 1000,
        });
        setWagerText('');
    };

    const buzzOpen = clue?.stage === 'OPEN' && now >= clue.openAt && now < clue.endsAt;
    const mayBuzz = clue?.stage === 'OPEN' && (!tv || steal === 'BUZZ') && !!myTeam && !excluded.includes(myTeam);
    const buzzed = !!buzzes?.includes(me);
    const buzz = () => {
        if (!clue || !mayBuzz || !buzzOpen || buzzed) return;
        vibrate(60);
        writeSynced({ [`gameState.buzz.${clue.n}`]: arrayUnion(me) });
    };

    /** Wen der Moderator eintragen kann: beim Reinrufen alle, die noch dürfen, bei Buzzern nur Seiten ohne Handy. */
    const shoutSides = isModerator && tv && clue?.stage === 'OPEN' && now < clue.endsAt
        ? order.filter((k) => (steal === 'SHOUT' || (steal === 'BUZZ' && phoneless.includes(k))) && !excluded.includes(k) && !buzzes?.includes(k))
        : [];
    const shout = (side: string) => {
        if (clue) writeSynced({ [`gameState.buzz.${clue.n}`]: arrayUnion(side) });
    };
    /** Vertippt: Nur der Moderator schreibt beim Reinrufen, die Liste darf also ersetzt werden. Das Fenster startet neu. */
    const unshout = (side: string) => {
        if (clue) writeSynced({ [`gameState.buzz.${clue.n}`]: (buzzes || []).filter((id) => id !== side), 'gameState.clue.endsAt': serverNowMs() + SHOUT_WINDOW_MS, 'gameState.answerBy': null });
    };

    const rule = (correct: boolean) => {
        if (!isJudge || !clue) return;
        if (serverNowMs() > lastRuling) return; // Zeit um: der Zeitablauf wertet
        applyRuling(correct);
    };
    const peek = () => {
        if (isJudge && myTeam && clue) write({ 'gameState.clue.peek': arrayUnion(myTeam) });
    };

    const skipClue = () => {
        if (isController && clue && clue.stage !== 'REVEAL' && window.confirm('Frage ohne Punkte auflösen?')) {
            writeSynced({ 'gameState.clue.stage': 'REVEAL', 'gameState.clue.winner': null });
        }
    };
    const nextClue = () => {
        if (!isController || !clue || clue.stage !== 'REVEAL') return;
        const winner = clue.winner ?? null;
        const done = isBoardDone({ ...used, [clue.cell]: { team: winner } }, board.cats.length);
        write({
            'gameState.phase': done ? 'END' : 'PLAYING',
            [`gameState.used.${clue.cell}`]: { team: winner },
            'gameState.picker': nextPicker({ mode: cfg.mode, order, picker, winner }),
            'gameState.clue': null,
        });
    };
    const endGame = () => {
        if (isController && window.confirm('Spiel mit dem aktuellen Stand beenden?')) write({ 'gameState.phase': 'END' });
    };
    const setScore = (team: string, v: number) => {
        if (isModerator) write({ [`gameState.scores.${team}`]: v });
    };

    // ---- Geräte im laufenden Spiel ändern (Host); im Setup mitschreiben, damit „Nochmal“ sie behält ----
    const assign = (next: Devices) => {
        if (!isHost) return;
        write({
            'gameState.cfg.tv.deviceId': next.tvId, 'gameState.cfg.moderatorId': next.moderatorId,
            'gameState.setup.tvId': next.tvId, 'gameState.setup.moderatorId': next.moderatorId,
        });
    };
    const devicePanel = isHost && tv && (
        <DevicePanel
            players={players}
            tvId={tv.deviceId}
            moderatorId={cfg.moderatorId}
            steal={tv.steal}
            gaps={phoneless.map(sideName)}
            onAssign={assign}
            onSteal={(v) => write({ 'gameState.cfg.tv.steal': v, 'gameState.setup.steal': v })}
        />
    );

    // ---- Rangliste ----
    const values = order.map((k) => scores[k] || 0);
    const ranking = [...order].sort((a, b) => (scores[b] || 0) - (scores[a] || 0));
    const finishGame = async (again = false) => {
        const points: LegacyPatch = lobby.settings?.globalLeaderboard ? {
            players: players.map((p) => {
                const s = teamOf(p.id);
                return { ...p, globalScore: (p.globalScore ?? 0) + (s ? globalPointsFor(rankOf(scores[s] || 0, values)) : 0) };
            }),
        } : {};
        if (again) {
            await updateLobbyStatus(null, null, { ...points, gameState: createRestartGameState('JEOPARDY', gs) });
            return;
        }
        // ACHTUNG: status 'LOBBY_WAITING' verwirft alle gameState-Keys desselben Patches.
        await updateLobbyStatus('LOBBY_WAITING', null, { ...points, gameState: {} });
    };

    // ---- Phasen ----

    if (gs.phase === 'SETUP') {
        return (
            <JeopardySetup
                players={players}
                me={me}
                setup={gs.setup}
                isHost={isHost}
                updateSetup={(key, v) => { if (isHost) write({ [`gameState.setup.${key}`]: v }); }}
                onStart={startGame}
            />
        );
    }

    const membersOf = (k: string) => (members[k] || []).map(nameOf).join(', ');
    const tvBase = {
        sides: order.map((k) => ({
            key: k, name: sideName(k), text: sideText(k), ring: sideRing(k), score: scores[k] || 0, token: token(k, 22),
            members: cfg.solo ? '' : membersOf(k), rank: rankOf(scores[k] || 0, values), active: k === (clue ? answering : picker),
        })),
        categories: board.cats.map((_, i) => catName(i)),
        used,
    };

    if (gs.phase === 'END' && isTv) {
        return (
            <JeopardyTv
                {...tvBase}
                ended
                clue={null}
                banner={{ title: '', sub: '', bg: '', token: null }}
                controls={isHost && (
                    <div className="flex gap-2 text-sm font-bold">
                        <button onClick={() => finishGame(true)} className="bg-amber-600 px-4 py-2 rounded-xl">Nochmal</button>
                        <button onClick={() => finishGame()} className="bg-slate-800 border border-slate-600 px-4 py-2 rounded-xl">Zurück zur Lobby</button>
                    </div>
                )}
            />
        );
    }

    if (gs.phase === 'END') {
        return (
            <div className="min-h-screen bg-slate-900 text-white p-4 sm:p-8">
                <div className="max-w-2xl mx-auto flex flex-col items-center">
                    <h2 className="text-4xl sm:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-400 to-orange-300 mb-8 tracking-wider uppercase mt-10">
                        Endergebnis
                    </h2>
                    <div className="w-full bg-slate-800 rounded-3xl p-5 sm:p-8 border border-slate-700 shadow-2xl mb-6 space-y-3">
                        {ranking.map((k) => {
                            const rank = rankOf(scores[k] || 0, values);
                            return (
                                <div key={k} className={`flex items-center gap-3 rounded-2xl p-4 border ${rank === 1 ? 'bg-yellow-500/10 border-yellow-500/40' : 'bg-slate-900/50 border-slate-700'}`}>
                                    <span className={`text-2xl font-black w-7 shrink-0 ${rank === 1 ? 'text-yellow-400' : 'text-slate-500'}`}>{rank}</span>
                                    {rank === 1 && <Crown size={20} className="text-yellow-400 shrink-0" />}
                                    <div className="min-w-0 flex-1">
                                        <p className={`font-bold truncate ${sideText(k)}`}>{sideName(k)}</p>
                                        {!cfg.solo && <p className="text-xs text-slate-500 truncate">{membersOf(k)}</p>}
                                    </div>
                                    <span className="font-mono text-xl text-amber-300 shrink-0">{scores[k] || 0}</span>
                                </div>
                            );
                        })}
                    </div>
                    {isHost ? (
                        <div className="w-full max-w-sm space-y-2">
                            <button onClick={() => finishGame(true)} className="w-full bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2">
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

    if (!playing) return null;

    // ---- PLAYING ----
    const highlight = clue ? answering : picker;
    const secondsLeft = deadline !== null ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0;
    const reading = clue?.stage === 'OPEN' && now < clue.openAt;
    const showTimer = clue && (clue.stage === 'ANSWER' || (clue.stage === 'OPEN' && deadline !== null));
    const isDD = !!clue && clue.cell === board.dd;
    const seesSolution = isModerator || (isJudge && !!myTeam && !!clue?.peek?.includes(myTeam));

    // ---- Wer ist gerade dran? Ein Banner in der Farbe des handelnden Teams ----
    // Am Fernseher buzzert ein Handy für das ganze Team, wer gedrückt hat, ist egal.
    const buzzedBy = (id: string, team: string) => (cfg.solo || tv ? sideName(team) : `${nameOf(id)} (${sideName(team)})`);
    let turn: { team: string | null; title: string; sub: string };
    if (!clue) {
        turn = { team: picker, title: `${sideName(picker)} wählt`, sub: myTeam === picker ? (cfg.solo ? 'Du bist dran — tippe ein Feld an.' : 'Ihr seid dran — tippt ein Feld an.') : isModerator ? (tv ? 'Lass dir das Feld ansagen und tippe es an.' : 'Du kannst auch für sie tippen.') : '' };
    } else if (clue.stage === 'WAGER') {
        turn = { team: clue.team, title: 'Daily Double!', sub: canWager ? 'Setzt euren Einsatz.' : `${sideName(clue.team)} setzt den Einsatz…` };
    } else if (clue.stage === 'ANSWER') {
        turn = { team: clue.team, title: `${sideName(clue.team)} antwortet`, sub: timeUp ? (isJudge ? 'Zeit ist um. War die Antwort rechtzeitig da?' : 'Zeit ist um — gleich wird gewertet.') : myTeam === clue.team ? 'Ihr seid dran — laut antworten!' : '' };
    } else if (clue.stage === 'OPEN' && active) {
        turn = { team: active.team, title: `${buzzedBy(active.id, active.team)} ${steal === 'SHOUT' ? 'war zuerst' : 'hat gebuzzert'}`, sub: active.team === myTeam ? (active.id === me ? 'Du antwortest — laut!' : 'Dein Team antwortet!') : 'antwortet jetzt' };
    } else if (clue.stage === 'OPEN') {
        turn = { team: null, title: reading ? 'Gleich geht’s los…' : steal === 'SHOUT' ? 'Reinrufen!' : cfg.mode === 'TURNS' ? 'Abstauben!' : 'Buzzer frei!', sub: reading ? 'Erst lesen, dann buzzern.' : cfg.mode === 'TURNS' ? `${sideName(clue.team)} lag falsch — wer weiß es?` : 'Wer zuerst drückt, antwortet.' };
    } else {
        turn = { team: clue.winner ?? null, title: clue.winner ? `${sideName(clue.winner)} hatte recht` : 'Niemand hatte recht', sub: '' };
    }

    // Buzz-Reihenfolge der offenen Frage: wer schon geantwortet hat, wer gerade, wer wartet.
    const queue = clue && clue.stage !== 'REVEAL'
        ? (buzzes || []).map((id) => ({ id, team: teamOf(id) })).filter((b): b is { id: string; team: string } => !!b.team)
            // Am Fernseher zählt das Team, nicht wer gedrückt hat: jedes nur einmal.
            .filter((b, i, all) => !tv || all.findIndex((x) => x.team === b.team) === i)
        : [];
    const queueState = (b: { id: string; team: string }) => {
        if (active?.id === b.id) return { label: 'antwortet', cls: 'text-white font-bold' };
        if (clue?.tried.includes(b.team)) return { label: 'war dran', cls: 'text-slate-500 line-through' };
        if (clue?.peek?.includes(b.team)) return { label: 'raus (Lösung gesehen)', cls: 'text-slate-500 line-through' };
        if (excluded.includes(b.team) || queue.find((q) => q.team === b.team)!.id !== b.id) return { label: 'Team schon in der Liste', cls: 'text-slate-500' };
        return { label: 'wartet', cls: 'text-slate-300' };
    };

    if (isTv) {
        const reveal = clue?.stage === 'REVEAL';
        return (
            <JeopardyTv
                {...tvBase}
                ended={false}
                banner={{ title: turn.title, sub: turn.sub, bg: turn.team ? sideBg(turn.team) : 'bg-slate-800', token: turn.team && token(turn.team, 28) }}
                clue={clue && {
                    category: catName(ci),
                    value,
                    question: clueData?.question ?? 'Frage nicht gefunden',
                    hint: clueCat?.hint,
                    solution: reveal ? clueData?.answer ?? '' : null,
                    seconds: showTimer ? secondsLeft : null,
                    queue: queue.map((b) => ({ id: b.id, name: buzzedBy(b.id, b.team), ...queueState(b) })),
                    log: reveal ? (clue.log || []).map((e) => ({ name: sideName(e.team), text: sideText(e.team), delta: signed(e.delta) })) : [],
                }}
                controls={devicePanel}
            />
        );
    }

    return (
        <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center p-2 sm:p-6 pb-24">
            <div className="w-full max-w-2xl mt-14 space-y-3">
                {deviceMissing && devicePanel}

                {/* Wer bin ich? */}
                {isModerator ? (
                    <p className="rounded-2xl bg-amber-600 text-white font-bold text-center py-2">Du moderierst</p>
                ) : myTeam ? (
                    <p className={`rounded-2xl ${sideBg(myTeam)} text-white font-bold text-center py-2 flex items-center justify-center gap-2`}>
                        {token(myTeam)} {cfg.solo ? 'Du spielst mit' : `Du bist ${sideName(myTeam)}`}
                    </p>
                ) : (
                    <p className="rounded-2xl bg-slate-700 text-slate-200 text-center py-2">Du schaust zu</p>
                )}

                {tv && isModerator && !cfg.solo && (
                    <TeamsButton teams={order.map((k) => ({ key: k, name: sideName(k), text: sideText(k), members: membersOf(k) }))} />
                )}

                {/* Spielstand; im Teammodus antippen = Mitglieder zeigen */}
                <div className="flex flex-wrap gap-1.5 justify-center text-sm">
                    {order.map((k) => {
                        const chip = (
                            <>
                                {token(k, 14)}
                                <span className={`font-bold ${sideText(k)}`}>{sideName(k)}{k === myTeam ? (cfg.solo ? ' (du)' : ' (ihr)') : ''}</span>
                                <span className="font-mono">{scores[k] || 0}</span>
                            </>
                        );
                        const cls = `px-2.5 py-1 rounded-xl bg-slate-800 border-2 flex items-center gap-1.5 ${k === highlight ? `${sideRing(k)} shadow-lg` : 'border-slate-700'}`;
                        return cfg.solo ? <span key={k} className={cls}>{chip}</span> : (
                            <button
                                key={k}
                                onClick={() => setShownTeam(shownTeam === k ? null : k)}
                                aria-expanded={shownTeam === k}
                                aria-label={`${sideName(k)}: Mitglieder zeigen`}
                                className={`${cls} ${shownTeam === k ? 'bg-slate-700' : ''}`}
                            >
                                {chip}
                            </button>
                        );
                    })}
                </div>
                {shownTeam && !cfg.solo && (
                    <div role="region" aria-label={`Mitglieder ${sideName(shownTeam)}`} className={`rounded-2xl border-2 ${sideRing(shownTeam)} bg-slate-800 p-3`}>
                        <p className={`font-bold mb-2 flex items-center gap-2 ${sideText(shownTeam)}`}>{token(shownTeam, 16)} {sideName(shownTeam)}</p>
                        <div className="flex flex-wrap gap-1.5">
                            {(members[shownTeam] || []).map((id) => (
                                <span key={id} className="px-2.5 py-1 rounded-lg bg-slate-900 text-sm">{nameOf(id)}{id === me ? ' (du)' : ''}</span>
                            ))}
                        </div>
                    </div>
                )}

                {/* Wer ist dran? */}
                <div aria-live="polite" className={`rounded-2xl px-4 py-3 text-center border-2 ${turn.team ? `${sideBg(turn.team)} border-white/30` : 'bg-slate-800 border-slate-600'} ${turn.team && turn.team === myTeam ? 'ring-4 ring-white/70' : ''}`}>
                    <p className="text-xl sm:text-2xl font-black flex items-center justify-center gap-2">
                        {turn.team && token(turn.team, 22)}
                        <span>{turn.title}</span>
                    </p>
                    {turn.sub && <p className="text-sm font-semibold text-white/90 mt-0.5">{turn.sub}</p>}
                </div>

                {queue.length > 0 && (
                    <ol aria-label="Buzz-Reihenfolge" className="bg-slate-800 rounded-2xl p-3 border border-slate-700 text-sm space-y-1">
                        {queue.map((b, i) => {
                            const st = queueState(b);
                            return (
                                <li key={b.id} className={`flex items-center gap-2 ${st.cls}`}>
                                    <span className="w-5 text-right font-mono">{i + 1}.</span>
                                    {token(b.team, 14)}
                                    <span className={`flex-1 truncate ${active?.id === b.id ? '' : sideText(b.team)}`}>{buzzedBy(b.id, b.team)}{b.id === me ? ' – du' : ''}</span>
                                    <span className="text-xs">{st.label}</span>
                                    {isModerator && steal === 'SHOUT' && !clue?.tried.includes(b.team) && (
                                        <button onClick={() => unshout(b.id)} aria-label={`${sideName(b.team)} zurücknehmen`} className="p-2 -my-1 text-slate-300 hover:text-white"><X size={16} /></button>
                                    )}
                                </li>
                            );
                        })}
                    </ol>
                )}

                {sharedPhone && !clue && (
                    <p className="rounded-2xl border border-amber-500/50 bg-amber-500/10 text-amber-200 text-center text-sm p-3">
                        {sideName(picker)} ist dran. Hat {cfg.solo ? sideName(picker) : `jemand aus ${sideName(picker)}`} das Handy? Dann jetzt weitergeben.
                    </p>
                )}

                {!clue ? (
                    // ---- Brett: 5 Spalten, passt auch auf schmale Handys ----
                    <div className="grid grid-cols-5 gap-1 sm:gap-2">
                        {board.cats.map((id, cIdx) => (
                            <div key={id} lang="de" className="min-h-[3.25rem] rounded-lg bg-blue-950 border border-blue-800 p-1 flex items-center justify-center text-center text-[10px] sm:text-xs font-bold uppercase leading-tight break-words hyphens-auto">
                                {catName(cIdx)}
                            </div>
                        ))}
                        {POINTS.map((p, pIdx) => board.cats.map((_, cIdx) => {
                            const cell = cellKey(cIdx, pIdx);
                            const done = used[cell];
                            return (
                                <button
                                    key={cell}
                                    onClick={() => pick(cIdx, pIdx)}
                                    disabled={!canPick || !!done}
                                    aria-label={done ? `${catName(cIdx)} ${p}: gespielt` : `${catName(cIdx)} für ${p}`}
                                    className={`aspect-[4/3] rounded-lg font-black text-base sm:text-2xl flex items-center justify-center ${done
                                        ? 'bg-slate-800/40 text-slate-600'
                                        : `bg-blue-700 text-amber-300 border border-blue-500 ${canPick ? 'hover:bg-blue-600 active:scale-95' : ''}`}`}
                                >
                                    {done ? '' : p}
                                </button>
                            );
                        }))}
                    </div>
                ) : (
                    // ---- Offene Frage ----
                    <div className="space-y-3">
                        <div className="bg-blue-800 rounded-3xl p-5 border-2 border-blue-500 text-center shadow-2xl">
                            <p className="text-xs uppercase tracking-wider text-blue-200">
                                {catName(ci)} · {isDD ? `Daily Double${clue.wager ? ` (Einsatz ${clue.wager})` : ''}` : value}
                            </p>
                            {clue.stage === 'WAGER'
                                ? <p className="text-4xl font-black text-amber-300 my-6">Daily Double!</p>
                                : (
                                    <>
                                        {/* Kurze Fragen (Flaggen-Emoji, „Frage zur Antwort“) groß, damit man sie vom Tisch aus sieht. */}
                                        <p className={`font-bold my-4 break-words ${(clueData?.question.length ?? 0) <= 12 ? 'text-6xl sm:text-7xl' : 'text-2xl sm:text-3xl'}`}>
                                            {clueData?.question ?? 'Frage nicht gefunden'}
                                        </p>
                                        {clueCat?.hint && <p className="text-sm text-blue-200 -mt-2 mb-3">{clueCat.hint}</p>}
                                    </>
                                )}
                            {showTimer && (
                                <p className={`font-mono text-lg flex items-center justify-center gap-1 ${secondsLeft <= 5 && !reading ? 'text-red-300' : 'text-blue-100'}`}>
                                    <Hourglass size={16} /> {reading ? 'gleich…' : `${secondsLeft} s`}
                                </p>
                            )}
                        </div>

                        {clue.stage === 'WAGER' && canWager && (
                            <div className="bg-slate-800 rounded-3xl p-4 border border-slate-700">
                                <label className="block text-sm text-slate-300 mb-2">
                                    Einsatz (5 bis {maxWager(scores[clue.team] || 0)})
                                </label>
                                <div className="flex gap-2">
                                    <input
                                        type="number"
                                        inputMode="numeric"
                                        aria-label="Einsatz"
                                        value={wagerText}
                                        onChange={(e) => setWagerText(e.target.value)}
                                        className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xl font-bold"
                                    />
                                    <button onClick={submitWager} disabled={!wagerText} className="bg-amber-600 hover:bg-amber-500 disabled:opacity-40 rounded-xl px-4 font-bold">Setzen</button>
                                </div>
                            </div>
                        )}

                        {mayBuzz && !isModerator && (
                            <button
                                onClick={buzz}
                                disabled={!buzzOpen || buzzed}
                                className={`mx-auto block w-44 h-44 rounded-full text-3xl font-black border-8 shadow-2xl transition-transform ${buzzed
                                    ? 'bg-slate-700 border-slate-600 text-slate-300'
                                    : buzzOpen ? 'bg-red-600 border-red-400 active:scale-95' : 'bg-red-900 border-red-800 text-red-300'}`}
                            >
                                {buzzed ? 'Gebuzzert' : reading ? 'Gleich…' : 'BUZZ'}
                            </button>
                        )}

                        <ShoutButtons sides={shoutSides.map((k) => ({ key: k, name: sideName(k), bg: sideBg(k) }))} onShout={shout} />
                        {sharedPhone && clue.stage === 'OPEN' && (
                            <p className="text-xs text-center text-slate-400">Wer dieses Handy hält, kennt die Lösung und staubt nicht mit ab.</p>
                        )}

                        {seesSolution && clueData && <Solution clue={clueData} />}

                        {isJudge && answering && (clue.stage === 'ANSWER' || clue.stage === 'OPEN') && (
                            <div className="bg-slate-800 rounded-3xl p-4 border border-slate-700 space-y-3">
                                {!seesSolution && (
                                    <button onClick={peek} className="w-full bg-slate-900 border border-slate-600 rounded-xl py-3 font-bold flex items-center justify-center gap-2">
                                        <Eye size={18} /> Lösung ansehen
                                        {myTeam && <span className="text-xs font-normal text-slate-400">(dann kann {cfg.solo ? 'du' : 'dein Team'} hier nicht mehr buzzern)</span>}
                                    </button>
                                )}
                                <RulingButtons
                                    label={active ? buzzedBy(active.id, active.team) : sideName(answering)}
                                    onRule={rule}
                                    disabled={now > lastRuling}
                                />
                            </div>
                        )}

                        {clue.stage === 'REVEAL' && (
                            <div className="space-y-3">
                                {clueData && !isModerator && <Solution clue={clueData} />}
                                {(clue.log || []).length > 0 && (
                                    <div className="bg-slate-800 rounded-2xl p-3 border border-slate-700 text-sm space-y-1">
                                        {(clue.log || []).map((e, i) => (
                                            <p key={i} className="flex justify-between">
                                                <span className={sideText(e.team)}>{sideName(e.team)}</span>
                                                <span className={`font-mono ${e.delta >= 0 ? 'text-green-400' : 'text-red-400'}`}>{signed(e.delta)}</span>
                                            </p>
                                        ))}
                                    </div>
                                )}
                                {isController ? (
                                    <button onClick={nextClue} className="w-full bg-gradient-to-r from-amber-500 to-orange-500 text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2">
                                        <ArrowRight size={18} /> Weiter
                                    </button>
                                ) : (
                                    <p className="text-center text-slate-500 text-sm">{cfg.moderatorId ? 'Der Moderator' : 'Der Host'} geht weiter…</p>
                                )}
                            </div>
                        )}

                        {isController && clue.stage !== 'REVEAL' && <SkipClueButton onSkip={skipClue} />}
                    </div>
                )}

                {isModerator && (
                    <ScoreEditor order={order} scores={scores} nameOf={sideName} textOf={sideText} onSet={setScore} />
                )}

                {!cfg.moderatorId && !clue && (
                    <p className="text-xs text-center text-slate-500 flex items-center justify-center gap-1">
                        <Mic size={12} /> Laut antworten — gewertet wird auf einem anderen Handy.
                    </p>
                )}

                {!deviceMissing && devicePanel && <div className="flex justify-center">{devicePanel}</div>}

                {isController && (
                    <button onClick={endGame} className="mx-auto text-sm text-slate-400 underline flex items-center gap-1">
                        <Flag size={14} /> Spiel beenden
                    </button>
                )}
            </div>
        </div>
    );
}
