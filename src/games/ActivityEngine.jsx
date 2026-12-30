import React, { useEffect, useRef, useState } from 'react';
import { doc, updateDoc } from '../lib/firestoreBridge';
import { serverNowMs, supabase } from '../lib/supabase';
import {
    Eye, Check, X, Flag, SkipForward, Play, Gavel, Trophy, Crown, ArrowRight, AlertTriangle, CornerDownRight, RotateCcw, Map as MapIcon, ChevronDown,
} from 'lucide-react';

import TABU from '../constants/activityTabu.json';
import MALEN from '../constants/activityMalen.json';
import PANTOMIME from '../constants/activityPantomime.json';
import {
    TEAM_KEYS, MIN_PLAYERS, FIELDS_PER_AREA, MAX_FALSE_REPORTS, HISTORY_LIMIT,
    TYPES, typeFor, nextTeam, freshTurn, repeatTurn, settleReport, shuffled, drawFromDeck, pickWatchers, movesFor, applyMoves, globalPointsFor, turnTime, withTime, averageTime, rankTeams, OPEN_OWN,
} from './activityLogic';
import { TYPE_INFO, TEAM_INFO, seenWords, rememberWord, introSeen, markIntroSeen } from './activityUi';
import { countToZero, fieldLabel, guideFor, levelsFor, moveNotes, roleOf, stayNote, ZERO_MS } from './activityGuide';
import ActivityBoard, { TeamToken } from './ActivityBoard';
import ActivityCanvas from './ActivityCanvas';
import ActivitySetup from './ActivitySetup';
import { IntroDialog, OpenRoundCard, RuleCard, RulesDialog, RefereePanel, ProposalBanner, ReportPanel } from './ActivityPanels';
import { FitWord, StatusBand, TeamsDialog, TeamStrip, TimerBar } from './ActivityStatus';

/**
 * Activity — Begriffe zeichnen, pantomimisch darstellen oder erklären;
 * erratene Begriffe ziehen die Teamfigur über das Brett.
 *
 * Phasen: SETUP -> PLAYING -> RESULTS. Innerhalb von PLAYING trägt
 * `gameState.turn` einen Versuch mit eigener laufender Nummer `n` und den
 * Stufen CHOOSE (Schwierigkeit wählen) -> READY (bereit? Begriff noch verdeckt) -> RUNNING
 * (Timer, ggf. PAUSED bei Meldung) -> REVEAL (Auflösung).
 *
 * Gleichzeitigkeit ohne Transaktionen: Wer den Versuch beenden will
 * (Erraten, Zeitablauf, Regelverstoß, Aufgeben, Abbruch), schreibt nur das
 * eine Feld `turn.result` samt Versuchsnummer. Verrechnet wird es
 * AUSSCHLIESSLICH vom Host, genau einmal (`appliedN`). Ergebnisse mit
 * falscher Nummer verwirft er. So zieht keine Figur doppelt.
 *
 * Gemeinsame Momente (Los, Auflösung, nächster Versuch) tragen zusätzlich
 * `gameState.phase` im Patch und werden dadurch nicht optimistisch angezeigt
 * (isSyncedMoment). Die Zeichnung läuft gar nicht über gameState, sondern
 * per Broadcast (ActivityCanvas).
 *
 * Wie überall: Logik im Client, Host-Autorität ist nur `if (!isHost)`,
 * Begriffe stehen im Klartext im gameState (s. CLAUDE.md).
 */

const DATA = { DRAW: MALEN, MIME: PANTOMIME, EXPLAIN: TABU };
const COUNTDOWN_MS = 3000 + ZERO_MS;
/** So lange darf nach Ablauf noch jemand, der prüft, „war rechtzeitig“ sagen. */
const GRACE_MS = 5000 + ZERO_MS;
/** So lange darf ein Darsteller/Aufpasser offline sein, bevor der Host ihn überspringt. */
const MISSING_GRACE_MS = 8000;

const REPORT_REASONS = {
    DRAW: ['Buchstabe/Zahl', 'Sprechen/Gesten', 'Sonstiges'],
    MIME: ['Ton/Sprechen', 'Gegenstand', 'Sonstiges'],
    EXPLAIN: ['Wortteil/abgeleitete Form', 'Sonstiges'],
};
const RESULT_NOUN = { DRAW: 'Zeichnung', MIME: 'Darstellung', EXPLAIN: 'Erklärung' };
const RESULT_LABEL = {
    erraten: 'Erraten',
    zeit: 'Zeit abgelaufen',
    regelverstoss: 'Regelverstoß',
    aufgegeben: 'Nicht erraten',
    abgebrochen: 'Abgebrochen',
};

/**
 * Wort-Statistik für die spätere Umstufung (scripts/activity-word-stats.mjs):
 * ein Ereignis pro gezeigtem Begriff. Wirft nie — die Partie läuft auch ohne.
 */
function logWord(lobbyCode, t, word, outcome, ms, limitMs) {
    if (!word || !t?.type || !t.difficulty) return;
    supabase.rpc('log_activity_word', {
        p_lobby_code: lobbyCode, p_type: t.type, p_word: word, p_difficulty: t.difficulty,
        p_outcome: outcome, p_ms: Math.round(ms), p_limit_ms: limitMs, p_open: !!t.open,
    }).then(() => {}, () => {});
}

/** Orange heißt: hier tippen. */
const PRIMARY = 'rounded-2xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-black flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition-transform';
const SECONDARY = 'min-h-11 rounded-xl bg-slate-800 border border-slate-600 font-bold flex items-center justify-center gap-2 disabled:opacity-40';

const poolFor = (type, d, cats) => cats.flatMap((c) => (DATA[type]?.[c] || []).filter((x) => x.difficulty === d));

export default function ActivityEngine({ lobby, user, isHost, db, updateLobbyStatus, onlineIds }) {
    const { gameState, players, id: lobbyCode } = lobby;
    const me = user.uid;

    // ---- Alle Hooks ganz oben, vor jedem phasenabhängigen return ----
    const [now, setNow] = useState(() => serverNowMs());
    const [rulesOpen, setRulesOpen] = useState(false);
    const [refereeOpen, setRefereeOpen] = useState(false);
    const [reportOpen, setReportOpen] = useState(false);
    const [teamsOpen, setTeamsOpen] = useState(false);
    const [introOpen, setIntroOpen] = useState(() => !introSeen());
    const [shieldHintSeen, setShieldHintSeen] = useState(false);
    const appliedRef = useRef(-1);
    const expiredRef = useRef(-1);
    const proposalRef = useRef(null);
    const holdRef = useRef(-1);
    const settledRef = useRef(null);
    const stateRef = useRef(gameState);
    useEffect(() => { stateRef.current = gameState; });

    const turn = gameState.turn || null;
    const playing = gameState.phase === 'PLAYING';
    const teams = gameState.teams || {};
    const order = gameState.order || [];
    const cfg = gameState.cfg || {};
    const three = !!gameState.three;
    const goal = gameState.goal || 1;
    const positions = gameState.positions || {};

    const lobbyRef = () => doc(db, 'lobbies', lobbyCode);
    const write = (patch) => updateDoc(lobbyRef(), patch);
    /** Gemeinsamer Moment: mit gameState.phase, damit niemand ihn früher sieht. */
    const writeSynced = (patch) => updateDoc(lobbyRef(), { 'gameState.phase': 'PLAYING', ...patch });

    // Leeres Set = Presence noch nicht da/kaputt: dann niemanden für weg halten.
    const isPresent = (id) => players.some((p) => p.id === id)
        && (!onlineIds || onlineIds.size === 0 || onlineIds.has(id));
    const nameOf = (id) => players.find((p) => p.id === id)?.name || 'Weg';
    const teamOf = (id) => Object.keys(teams).find((k) => teams[k].includes(id)) || null;
    const teamName = (k) => (three ? `${nameOf(teams[k]?.[0])} · ${TEAM_INFO[k]?.label}` : `Team ${TEAM_INFO[k]?.label}`);
    const activeTeams = order.filter((k) => (teams[k] || []).some(isPresent));
    const notEnough = playing && (three ? activeTeams.length < MIN_PLAYERS : activeTeams.length < 2);

    const card = turn?.card != null ? poolFor(turn.type, turn.difficulty, cfg.categories || [])[turn.card] : null;
    const running = turn?.stage === 'RUNNING';
    const countdownMs = running ? Math.max(0, turn.startAt - now) : 0;
    const countdown = countdownMs > 0;
    // Bei 0 läuft noch eine Sekunde normal weiter, erst dann kommt die Frage „War es noch rechtzeitig?“.
    const grace = running && !turn.result && now >= turn.endsAt + ZERO_MS;
    const remainingMs = turn
        ? (turn.stage === 'PAUSED' ? turn.remainingMs : Math.max(0, Math.min(turn.endsAt - Math.max(now, turn.startAt), (cfg.seconds || 60) * 1000)))
        : 0;
    const actorMissing = playing && !!turn && turn.stage !== 'REVEAL' && !isPresent(turn.actor);
    const watchersMissing = playing && !!turn && turn.stage !== 'REVEAL' && !turn.result
        && (turn.watchers || []).length > 0 && !(turn.watchers || []).some(isPresent);

    // Uhr für Timer/Countdown (Serverzeit, s. measureClockOffset in useLobby).
    useEffect(() => {
        if (!playing) return undefined;
        const timer = setInterval(() => setNow(serverNowMs()), 250);
        return () => clearInterval(timer);
    }, [playing]);

    // Beim Pantomimen berührt niemand das Display — Bildschirm wach halten.
    const wakeWanted = playing && !!turn && ['READY', 'RUNNING', 'PAUSED'].includes(turn.stage);
    useEffect(() => {
        if (!wakeWanted || !navigator.wakeLock) return undefined;
        let lock = null;
        let cancelled = false;
        navigator.wakeLock.request('screen')
            .then((l) => { if (cancelled) l.release().catch(() => {}); else lock = l; })
            .catch(() => {});
        // shortcut: nach einem Tab-Wechsel wird der Lock nicht neu angefordert, erst beim nächsten Versuch.
        return () => { cancelled = true; lock?.release().catch(() => {}); };
    }, [wakeWanted]);

    // Aufgelöste Begriffe merken, damit sie in der nächsten Partie nicht wieder gezogen werden.
    const revealedWord = turn?.stage === 'REVEAL' ? card?.word : null;
    useEffect(() => { rememberWord(revealedWord); }, [revealedWord]);

    // Neuer Schritt, neuer Bildschirm: der Satz „Was passiert gerade?“ soll immer zu sehen sein.
    const screenKey = `${gameState?.phase}-${turn?.n}-${turn?.stage}`;
    useEffect(() => { window.scrollTo(0, 0); }, [screenKey]);

    // ---- Host: Ergebnis genau einmal verrechnen ----
    useEffect(() => {
        if (!isHost || !playing || !turn?.result || turn.stage === 'REVEAL') return;
        if (turn.result.n !== turn.n) {
            // Verspätetes Ereignis aus einem früheren Versuch.
            write({ 'gameState.turn.result': null });
            return;
        }
        if (gameState.appliedN === turn.n || appliedRef.current === turn.n) return;
        appliedRef.current = turn.n;
        // Schlägt der RPC fehl, Riegel lösen: der nächste Render versucht es erneut.
        applyResult(turn, turn.result).catch(() => { appliedRef.current = -1; });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isHost, playing, turn?.n, turn?.result, turn?.stage, gameState.appliedN]);

    // ---- Zeitablauf: Host UND Darsteller dürfen auslösen (idempotent) ----
    useEffect(() => {
        if (!playing || !running || turn.result || now < turn.endsAt + ZERO_MS + GRACE_MS) return;
        if (!(isHost || turn.actor === me) || expiredRef.current === turn.n) return;
        expiredRef.current = turn.n;
        write({ 'gameState.turn.result': { n: turn.n, kind: 'zeit', by: me } });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [now, playing, running, turn?.n, turn?.endsAt, turn?.result, isHost]);

    // ---- Host: verschwundenen Darsteller/Aufpasser nach kurzer Gnadenfrist behandeln ----
    useEffect(() => {
        if (!isHost || !(actorMissing || watchersMissing)) return undefined;
        const n = turn.n;
        const timer = setTimeout(() => {
            const gs = stateRef.current;
            if (gs.turn?.n !== n || gs.turn.result) return;
            if (actorMissing) {
                write({ 'gameState.turn.result': { n, kind: 'abgebrochen', by: me } });
                return;
            }
            const { watchers, guesser } = watchersFor(gs, gs.turn);
            write({ 'gameState.turn.watchers': watchers, 'gameState.turn.guesser': guesser });
        }, MISSING_GRACE_MS);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isHost, actorMissing, watchersMissing, turn?.n]);

    // ---- Host: zu wenige Spieler -> laufenden Timer anhalten ----
    useEffect(() => {
        if (!isHost || !notEnough || !running || turn.result || holdRef.current === turn.n) return;
        holdRef.current = turn.n;
        hostPause();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isHost, notEnough, running, turn?.n]);

    // ---- Host: Abstimmung (Schiedsrichter-Modus VOTE) auswerten ----
    const proposal = gameState.proposal || null;
    useEffect(() => {
        if (!isHost || !proposal || proposalRef.current === proposal.id) return;
        const voters = players.map((p) => p.id);
        const yes = voters.filter((id) => proposal.votes?.[id] === true).length;
        const no = voters.filter((id) => proposal.votes?.[id] === false).length;
        // Einfache Mehrheit aller aktiven Spieler; Gleichstand = bleibt wie es ist.
        if (yes * 2 > voters.length) {
            proposalRef.current = proposal.id;
            // finally: auch wenn die Korrektur scheitert, darf die Abstimmung nicht ewig stehen bleiben.
            runTool(proposal.kind, proposal.payload, 'Gruppe').finally(() => write({ 'gameState.proposal': null }));
        } else if (no * 2 >= voters.length) {
            proposalRef.current = proposal.id;
            write({ 'gameState.proposal': null });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isHost, proposal, players]);

    // ---- Host: Meldung auswerten, sobald beide betroffenen Teams geantwortet haben ----
    const rep = turn?.report?.status === 'OPEN' ? turn.report : null;
    const repAlone = cfg.referee === 'OFF';   // ohne Schiedsrichter entscheidet der Darsteller allein
    const verdict = rep && !repAlone ? settleReport(rep.votes, turn.team, teamOf(rep.by)) : null;
    useEffect(() => {
        const key = `${turn?.n}-${rep?.by}`;
        if (!isHost || !verdict || turn.stage !== 'PAUSED' || settledRef.current === key) return;
        settledRef.current = key;
        if (verdict === 'REPEAT') repeatNow(`Meldung „${rep.reason}“ von ${nameOf(rep.by)}: Durchgang von ${nameOf(turn.actor)} wird wiederholt`);
        else decideReport(verdict === 'VIOLATION', 'beide Teams');
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isHost, verdict, turn?.n, turn?.stage, rep?.by]);

    // ---- Aktionen ----

    const watchersFor = (gs, { team, type, open }) => pickWatchers({
        mode: gs.cfg.watcher, three: gs.three, open, type, actorTeam: team, teams: gs.teams,
        present: isPresent, watchCount: gs.watchCount || {}, teamWatchCount: gs.teamWatchCount || {},
    });
    /** Andere Art, andere Aufpasser: nur zu dritt und in offenen Runden hängen sie davon ab. */
    const withType = (gs, t, type) => ({ ...t, type, ...((gs.three || t.open) && watchersFor(gs, { ...t, type })) });

    /** Figur versetzt, bevor ihr Team angefangen hat: Die Aufgabe richtet sich nach dem neuen Feld, also neu wählen. */
    const retypePatch = (gs, newPositions) => {
        const t = gs.turn;
        if (!['CHOOSE', 'READY'].includes(t?.stage) || t.result) return {};
        const type = typeFor(newPositions[t.team] || 0, gs.startType);
        return type === t.type ? {} : { 'gameState.turn': { ...withType(gs, t, type), ...freshTurn, moved: true } };
    };

    /** Wer ist als Nächstes dran und womit? Auch für die Vorschau in der Auflösung. */
    const nextUp = (gs) => {
        const team = nextTeam(gs.order, gs.turn?.team, (k) => gs.teams[k].some(isPresent));
        if (!team) return null;
        const members = gs.teams[team].filter(isPresent);
        const count = gs.actorCount?.[team] || 0;
        return { team, actor: members[count % members.length], type: typeFor(gs.positions[team] || 0, gs.startType) };
    };

    /** Nächsten Versuch zusammenstellen (nur Host). Liefert gameState-Teilwerte. */
    const buildTurn = (gs) => {
        const next = nextUp(gs);
        if (!next) return null;
        const { team, actor, type } = next;
        const open = !gs.three && Math.random() * 100 < (gs.cfg.openChance || 0);
        const { watchers, guesser } = watchersFor(gs, { team, type, open });
        const watchCount = { ...(gs.watchCount || {}) };
        watchers.forEach((id) => { watchCount[id] = (watchCount[id] || 0) + 1; });
        const teamWatchCount = { ...(gs.teamWatchCount || {}) };
        if (gs.cfg.watcher === 'ONE_TEAM' && !open && !gs.three && watchers[0]) {
            const wt = Object.keys(gs.teams).find((k) => gs.teams[k].includes(watchers[0]));
            teamWatchCount[wt] = (teamWatchCount[wt] || 0) + 1;
        }
        return {
            turn: {
                ...freshTurn, n: (gs.turn?.n || 0) + 1, team, actor, type, open, watchers, guesser,
            },
            actorCount: { ...(gs.actorCount || {}), [team]: (gs.actorCount?.[team] || 0) + 1 },
            watchCount,
            teamWatchCount,
        };
    };

    const startGame = async (setup) => {
        if (!isHost) return;
        const isThree = players.length === MIN_PLAYERS;
        const ids = shuffled(players.map((p) => p.id));
        const gameTeams = isThree
            ? Object.fromEntries(ids.map((id, i) => [TEAM_KEYS[i], [id]]))
            : Object.fromEntries(Object.entries(setup.teams).filter(([, m]) => m.length > 0));
        const keys = Object.keys(gameTeams);
        const state = {
            phase: 'PLAYING',
            setup: gameState.setup,           // Rohwerte, überleben "Spiel neu starten"
            restartVersion: gameState.restartVersion,
            optedOut: gameState.optedOut,
            cfg: { ...setup, teams: undefined },
            three: isThree,
            teams: gameTeams,
            order: shuffled(keys),
            goal: setup.length * FIELDS_PER_AREA + 1,
            startType: shuffled(TYPES)[0],    // auf dem Startfeld für alle Teams dieselbe Art
            positions: Object.fromEntries(keys.map((k) => [k, 0])),
            skipsLeft: Object.fromEntries(keys.map((k) => [k, setup.skips])),
            falseReports: {},
            times: {},                        // { team: { n: ms } }, entscheidet auf Wunsch den Gleichstand
            decks: {},
            history: [],
            appliedN: 0,
            proposal: null,
            turn: null,
        };
        await updateDoc(lobbyRef(), { gameState: { ...state, ...buildTurn(state) } });
    };

    const nextTurn = async () => {
        if (!isHost || turn?.stage !== 'REVEAL') return;
        if (order.some((k) => (positions[k] || 0) >= goal)) {
            await write({ 'gameState.phase': 'RESULTS' });
            return;
        }
        const next = buildTurn(gameState);
        if (!next) return;
        await writeSynced({
            'gameState.turn': next.turn,
            'gameState.actorCount': next.actorCount,
            'gameState.watchCount': next.watchCount,
            'gameState.teamWatchCount': next.teamWatchCount,
        });
    };

    /** Host: Ergebnis verrechnen, Protokoll schreiben, Auflösung zeigen. */
    const applyResult = async (t, result) => {
        const info = {
            three, open: t.open, team: t.team, difficulty: t.difficulty || 0,
            watcherTeams: (t.watchers || []).map(teamOf).filter(Boolean),
        };
        const before = { ...positions };
        const after = applyMoves(before, movesFor(info, result), goal, three);
        const word = t.card != null ? poolFor(t.type, t.difficulty, cfg.categories || [])[t.card]?.word : null;
        const limitMs = (cfg.seconds || 60) * 1000;
        const ms = result.ms ?? elapsedMs(t);
        const entry = {
            n: t.n, team: t.team, actor: t.actor, type: t.type, open: t.open, difficulty: t.difficulty,
            watchers: t.watchers || [], guesser: t.guesser || null, word, kind: result.kind, winner: result.winner || null,
            before, ms, reports: t.reportLog || [],
        };
        await writeSynced({
            'gameState.positions': after,
            'gameState.history': [...(gameState.history || []), entry].slice(-HISTORY_LIMIT),
            'gameState.appliedN': t.n,
            'gameState.times': withTime(gameState.times, t.team, t.n, turnTime(result.kind, ms, limitMs)),
            'gameState.turn.stage': 'REVEAL',
        });
        if (result.kind !== 'abgebrochen') logWord(lobbyCode, t, word, result.kind, ms - (t.cardFromMs || 0), limitMs);
    };

    const finish = (kind, winner = null) => {
        if (!turn || turn.result || turn.stage === 'REVEAL') return;
        write({ 'gameState.turn.result': { n: turn.n, kind, winner, by: me, ms: elapsedMs(turn) } });
    };

    const chooseDifficulty = (d) => {
        if (turn?.actor !== me || turn.stage !== 'CHOOSE') return;
        const pool = poolFor(turn.type, d, cfg.categories || []);
        if (!pool.length) return;
        const key = `${turn.type}${d}`;
        const seen = seenWords();
        const { index, deck } = drawFromDeck(gameState.decks?.[key], pool.length, Math.random, (i) => seen.has(pool[i].word));
        write({
            'gameState.turn.type': turn.type,   // gehört zur Karte, falls der Host gleichzeitig die Figur versetzt
            'gameState.turn.difficulty': d,
            'gameState.turn.card': index,
            'gameState.turn.stage': 'READY',
            [`gameState.decks.${key}`]: deck,
        });
    };

    // TURN: Budget gilt pro Zug (turn.skipsUsed), GAME: pro Team für die ganze Partie.
    const perTurn = cfg.skipScope === 'TURN';
    const skipsLeft = !turn ? 0
        : perTurn ? (cfg.skips < 0 ? -1 : Math.max(0, cfg.skips - (turn.skipsUsed || 0)))
            : gameState.skipsLeft?.[turn.team] ?? 0;
    const skipCard = () => {
        // Erst nach dem Countdown: vorher ist der Begriff noch verdeckt.
        if (turn?.actor !== me || skipsLeft === 0 || turn.result || turn.stage !== 'RUNNING' || serverNowMs() < turn.startAt || serverNowMs() >= turn.endsAt) return;
        const pool = poolFor(turn.type, turn.difficulty, cfg.categories || []);
        const key = `${turn.type}${turn.difficulty}`;
        const seen = seenWords();
        const { index, deck } = drawFromDeck(gameState.decks?.[key], pool.length, Math.random, (i) => seen.has(pool[i].word));
        // Der Timer läuft beim Tausch bewusst weiter.
        rememberWord(card?.word);
        const elapsed = elapsedMs(turn);
        logWord(lobbyCode, turn, card?.word, 'tausch', elapsed - (turn.cardFromMs || 0), (cfg.seconds || 60) * 1000);
        write({
            'gameState.turn.card': index,
            'gameState.turn.cardFromMs': elapsed,   // ab hier läuft die Zeit des neuen Begriffs
            [`gameState.decks.${key}`]: deck,
            ...(perTurn
                ? { 'gameState.turn.skipsUsed': (turn.skipsUsed || 0) + 1 }
                : skipsLeft > 0 && { [`gameState.skipsLeft.${turn.team}`]: skipsLeft - 1 }),
        });
    };

    const go = () => {
        if (turn?.actor !== me || turn.stage !== 'READY') return;
        const startAt = serverNowMs() + COUNTDOWN_MS;
        writeSynced({
            'gameState.turn.stage': 'RUNNING',
            'gameState.turn.startAt': startAt,
            'gameState.turn.endsAt': startAt + (cfg.seconds || 60) * 1000,
        });
    };

    const currentRemaining = () => {
        const t = stateRef.current.turn;
        const n = serverNowMs();
        return Math.max(0, Math.min(t.endsAt - Math.max(n, t.startAt), (cfg.seconds || 60) * 1000));
    };
    /** Verbrauchte Zeit im Durchgang, gemessen beim Tipp und nicht erst, wenn der Host verrechnet. */
    const elapsedMs = (t) => (cfg.seconds || 60) * 1000 - (t.stage === 'PAUSED' ? t.remainingMs : currentRemaining());
    const resumePatch = (remaining) => {
        const n = serverNowMs();
        return { 'gameState.turn.stage': 'RUNNING', 'gameState.turn.startAt': n, 'gameState.turn.endsAt': n + remaining, 'gameState.turn.hold': false };
    };

    // Regelverstoß-Verfahren (Meldung -> beide betroffenen Teams antworten, s. settleReport)
    const falseReports = gameState.falseReports || {};
    const myTeam = teamOf(me);
    const isActor = turn?.actor === me;
    const isWatcher = !!turn?.watchers?.includes(me);
    const isOpponent = !!turn && !!myTeam && myTeam !== turn.team;
    const canReport = isOpponent && running && !countdown && !turn.result && !turn.reporters?.[me]
        && (falseReports[me] || 0) < MAX_FALSE_REPORTS;

    const report = (reason) => {
        setReportOpen(false);
        if (!canReport) return;
        write({
            'gameState.turn.stage': 'PAUSED',
            'gameState.turn.remainingMs': currentRemaining(),
            'gameState.turn.report': { by: me, reason, status: 'OPEN', votes: {} },
            [`gameState.turn.reporters.${me}`]: true,
        });
    };

    /** valid = Regelverstoß bestätigt. decider: 'Darsteller' | 'beide Teams'. */
    const decideReport = async (valid, decider) => {
        const t = stateRef.current.turn;
        const r = t?.report;
        if (r?.status !== 'OPEN' || t.result) return;
        const log = [...(t.reportLog || []), { by: r.by, reason: r.reason, decision: valid ? 'stimmt' : 'stimmt nicht', decider }];
        if (valid) {
            await write({
                'gameState.turn.report.status': 'CONFIRMED',
                'gameState.turn.reportLog': log,
                'gameState.turn.result': { n: t.n, kind: 'regelverstoss', by: me },
            });
            return;
        }
        await write({
            'gameState.turn.report.status': 'REJECTED',
            'gameState.turn.reportLog': log,
            [`gameState.falseReports.${r.by}`]: (stateRef.current.falseReports?.[r.by] || 0) + 1,
            ...resumePatch(t.remainingMs ?? currentRemaining()),
        });
    };

    // ---- Host-Werkzeuge (Notfälle immer, Korrekturen je nach Schiedsrichter-Modus) ----
    const hostLog = (text) => [...(stateRef.current.history || []), { host: true, n: stateRef.current.turn?.n, text }].slice(-HISTORY_LIMIT);

    const hostPause = () => {
        const t = stateRef.current.turn;
        if (!isHost || t?.stage !== 'RUNNING' || t.result) return;
        write({ 'gameState.turn.stage': 'PAUSED', 'gameState.turn.remainingMs': currentRemaining(), 'gameState.turn.hold': true });
    };
    const hostResume = () => {
        const t = stateRef.current.turn;
        if (!isHost || t?.stage !== 'PAUSED' || !t.hold) return;
        write(resumePatch(t.remainingMs));
    };
    const hostAbort = () => { if (isHost) finish('abgebrochen'); };
    /** Durchgang wiederholen: geht in jedem Schiedsrichter-Modus, weil sich die Runde vorher am Tisch einigt. */
    const repeat = isHost ? repeatTurn(gameState) : null;
    const repeatNow = (text) => {
        const gs = stateRef.current;
        const again = isHost && repeatTurn(gs);
        if (!again) return;
        const oldType = (gs.history || []).find((e) => !e.host && !again.history.includes(e))?.type || gs.turn.type;
        writeSynced({
            'gameState.turn': again.turn.type === oldType ? again.turn : withType(gs, again.turn, again.turn.type),
            'gameState.times': again.times,
            'gameState.positions': again.positions,
            'gameState.history': [...again.history, { host: true, n: again.turn.n, text }].slice(-HISTORY_LIMIT),
            'gameState.actorCount': again.actorCount,
            'gameState.proposal': null,
        });
    };
    const hostEnd = () => { if (isHost && window.confirm('Spiel jetzt mit Zwischenstand beenden?')) write({ 'gameState.phase': 'RESULTS' }); };
    const assignSpectator = (id, team) => {
        if (!isHost || three || !teams[team]) return;
        write({ [`gameState.teams.${team}`]: [...teams[team], id], 'gameState.history': hostLog(`${nameOf(id)} spielt jetzt in ${teamName(team)} mit`) });
    };

    /** „Ergebnis der Zeichnung von „Zebra“ (Anna)“. Ohne Begriff, wenn vor dem Ziehen abgebrochen wurde. */
    const resultNameOf = (e) => `Ergebnis der ${RESULT_NOUN[e.type]} von ${e.word ? `„${e.word}“ (${nameOf(e.actor)})` : nameOf(e.actor)}`;

    /** Korrekturen. In VOTE laufen sie erst über eine Abstimmung hierher. */
    const runTool = async (kind, payload, by = 'Host') => {
        if (!isHost) return;
        const gs = stateRef.current;
        if (kind === 'result') {
            const hist = gs.history || [];
            const idx = hist.map((e) => !e.host && e.n === gs.appliedN).lastIndexOf(true);
            if (idx < 0) return;
            const e = hist[idx];
            const info = { three: gs.three, open: e.open, team: e.team, difficulty: e.difficulty || 0, watcherTeams: (e.watchers || []).map(teamOf).filter(Boolean) };
            // Nur den Unterschied zwischen altem und neuem Ergebnis verrechnen: so bleiben Feldkorrekturen von danach erhalten.
            const was = applyMoves(e.before, movesFor(info, e), gs.goal, gs.three);
            const is = applyMoves(e.before, movesFor(info, payload), gs.goal, gs.three);
            const after = Object.fromEntries(Object.keys(gs.positions).map((k) => [k, Math.max(0, gs.positions[k] + (is[k] || 0) - (was[k] || 0))]));
            const updated = [...hist];
            updated[idx] = { ...e, kind: payload.kind, winner: payload.winner || null };
            const label = payload.winner ? `${RESULT_LABEL[payload.kind]} (${teamName(payload.winner)})` : RESULT_LABEL[payload.kind];
            const limitMs = (cfg.seconds || 60) * 1000;
            await write({
                'gameState.positions': after,
                ...retypePatch(gs, after),
                'gameState.times': withTime(gs.times, e.team, e.n, turnTime(payload.kind, e.ms ?? limitMs, limitMs)),
                'gameState.history': [...updated, { host: true, n: gs.turn?.n, text: `${by}: ${resultNameOf(e)} geändert auf ${label}` }].slice(-HISTORY_LIMIT),
            });
            return;
        }
        if (kind === 'adjust') {
            const after = { ...gs.positions };
            const patch = {};
            const texts = [];
            for (const [team, change] of Object.entries(payload.pos).filter(([, n]) => n)) {
                after[team] = Math.max(0, Math.min(gs.goal + OPEN_OWN, (after[team] || 0) + change));
                texts.push(`${teamName(team)} auf ${fieldLabel(after[team], gs.goal)} gesetzt`);
            }
            for (const [team, change] of Object.entries(payload.skips).filter(([, n]) => n)) {
                const value = Math.max(0, (gs.skipsLeft?.[team] ?? 0) + change);
                patch[`gameState.skipsLeft.${team}`] = value;
                texts.push(`${teamName(team)} darf noch ${value}× überspringen`);
            }
            await write({ ...patch, 'gameState.positions': after, ...retypePatch(gs, after), 'gameState.history': hostLog(`${by}: ${texts.join(', ')}`) });
            return;
        }
        if (kind === 'ban') {
            await write({
                [`gameState.falseReports.${payload.id}`]: payload.banned ? MAX_FALSE_REPORTS : 0,
                'gameState.history': hostLog(`${by}: ${nameOf(payload.id)} ${payload.banned ? 'darf nicht mehr melden' : 'darf wieder melden'}`),
            });
        }
    };

    const propose = (kind, payload, label) => {
        if (proposal) return;
        write({ 'gameState.proposal': { id: `${Date.now()}`, kind, payload, label, by: me, votes: { [me]: true } } });
    };
    const vote = (yes) => { if (proposal) write({ [`gameState.proposal.votes.${me}`]: yes }); };
    /** Korrektur über das Werkzeug: direkt (HOST) oder als Vorschlag (VOTE). */
    const correction = (kind, payload, label) => {
        if (!isHost || cfg.referee === 'OFF') return;
        if (kind !== 'ban') setRefereeOpen(false);   // dahinter stehen die neuen Felder bzw. die Abstimmung
        if (cfg.referee === 'VOTE') propose(kind, payload, label);
        else runTool(kind, payload);
    };

    // ---- Rangliste (Ende und Zwischenstand) ----
    const ranks = rankTeams(order, positions, gameState.times, cfg.tiebreak === 'TIME');
    const ranking = [...order].sort((a, b) => ranks[a] - ranks[b]);

    const finishGame = async () => {
        // ACHTUNG: status 'LOBBY_WAITING' verwirft alle gameState-Keys desselben Patches.
        if (lobby.settings?.globalLeaderboard) {
            const newPlayers = players.map((p) => {
                const t = teamOf(p.id);
                const added = t ? globalPointsFor(ranks[t]) : 0;
                return { ...p, globalScore: (p.globalScore ?? 0) + added };
            });
            await updateLobbyStatus('LOBBY_WAITING', null, { players: newPlayers, gameState: {} });
        } else {
            await updateLobbyStatus('LOBBY_WAITING', null, { gameState: {} });
        }
    };

    const closeIntro = () => { markIntroSeen(); setIntroOpen(false); };

    // ---- Phasen ----

    if (gameState.phase === 'SETUP') {
        return (
            <>
                <ActivitySetup
                    players={players}
                    setup={gameState.setup}
                    isHost={isHost}
                    updateSetup={(key, value) => isHost && write({ [`gameState.setup.${key}`]: value })}
                    onStart={startGame}
                    onHelp={() => setIntroOpen(true)}
                />
                {introOpen && <IntroDialog three={players.length === MIN_PLAYERS} onClose={closeIntro} />}
            </>
        );
    }

    if (gameState.phase === 'RESULTS') {
        const winners = ranking.filter((k) => ranks[k] === 1);
        const inGoal = order.filter((k) => (positions[k] || 0) >= goal).length;
        const sameField = (k) => order.filter((o) => (positions[o] || 0) === (positions[k] || 0)).length > 1;
        const byTime = cfg.tiebreak === 'TIME' && sameField(winners[0]) && winners.length === 1;
        const reason = byTime ? 'Gleich viele Felder, aber im Schnitt schneller.'
            : inGoal === 0 ? 'Vorzeitig beendet, es zählt der Zwischenstand.'
                : winners.length > 1 ? 'Gleich viele Felder im Ziel.'
                    : inGoal > 1 ? 'Am weitesten über das Ziel hinaus.' : 'Zuerst im Ziel.';
        return (
            <div className="relative min-h-screen overflow-hidden bg-gradient-to-b from-orange-900/60 to-slate-900 to-60% text-white p-4 sm:p-8">
                {/* Konfetti aus den Figuren der Sieger */}
                <div className="pointer-events-none absolute inset-0 hidden motion-safe:block" aria-hidden>
                    {Array.from({ length: 18 }, (_, i) => (
                        <span key={i} className="absolute -top-8 animate-[activity-fall_3.2s_ease-in_both]" style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 170) % 1500}ms` }}>
                            <TeamToken team={winners[i % winners.length]} size={14 + (i % 3) * 6} />
                        </span>
                    ))}
                </div>
                <div className="relative max-w-lg mx-auto flex flex-col items-center pt-14">
                    <div className="flex gap-3 motion-safe:animate-[activity-pop_600ms_ease-out_both]">
                        {winners.map((k) => <TeamToken key={k} team={k} size={96} letter={three ? nameOf(teams[k]?.[0]).charAt(0).toUpperCase() : undefined} />)}
                    </div>
                    <h2 className="mt-5 text-4xl font-black text-center text-balance break-words">
                        {winners.length > 1 ? 'Gleichstand!' : `${three ? nameOf(teams[winners[0]]?.[0]) : teamName(winners[0])} gewinnt!`}
                    </h2>
                    <p className="mt-2 mb-8 text-slate-300 text-center">{reason}</p>
                    <ol className="w-full space-y-2 mb-8">
                        {ranking.map((k) => {
                            const rank = ranks[k];
                            const average = cfg.tiebreak === 'TIME' && sameField(k) ? averageTime(gameState.times, k) : null;
                            return (
                                <li key={k} className={`flex items-center gap-3 rounded-2xl p-4 ${rank === 1 ? 'bg-orange-500 text-slate-950' : 'bg-slate-800'}`}>
                                    <span className="text-2xl font-black w-7 shrink-0 tabular-nums">{rank}</span>
                                    <TeamToken team={k} size={24} />
                                    <span className="min-w-0 flex-1">
                                        <span className="block font-bold truncate">{teamName(k)}</span>
                                        {!three && <span className="block text-sm truncate opacity-80">{(teams[k] || []).map(nameOf).join(', ')}</span>}
                                    </span>
                                    {rank === 1 && <Crown size={22} className="shrink-0" aria-hidden />}
                                    <span className="font-bold tabular-nums shrink-0">{fieldLabel(positions[k] || 0, goal)}
                                        {average !== null && <span className="block text-right text-sm font-medium">Ø {(average / 1000).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s</span>}
                                    </span>
                                </li>
                            );
                        })}
                    </ol>
                    {isHost ? (
                        <button onClick={finishGame} className={`w-full py-4 text-lg ${PRIMARY}`}>
                            <Trophy size={20} /> Zurück zur Lobby
                        </button>
                    ) : (
                        <p className="text-slate-400 text-sm">Der Host bringt euch gleich zurück zur Lobby.</p>
                    )}
                </div>
            </div>
        );
    }

    if (!playing || !turn) return null;

    // ---- PLAYING ----
    const typeInfo = TYPE_INFO[turn.type];
    const role = roleOf({ me, turn, teams, three });
    // Begriff erst nach "Los" + Countdown — sonst ließe er sich vorab aussuchen und durchdenken.
    const seesCard = (isActor || isWatcher) && ((running && !countdown) || turn.stage === 'PAUSED') && card;
    const actorName = nameOf(turn.actor);
    const repTeams = rep ? [turn.team, teamOf(rep.by)] : [];
    const repDecides = !!rep && (repAlone ? isActor : repTeams.includes(myTeam));
    const canConfirmGuess = (isActor || isWatcher) && running && !countdown && !turn.result;
    const bannedMe = (falseReports[me] || 0) >= MAX_FALSE_REPORTS;
    const hostInvolved = isHost && (isActor || rep?.by === me);

    // Wer im offenen/Drei-Spieler-Wettlauf zuerst geraten hat.
    const winnerChoices = three
        ? (turn.guesser ? null : order.filter((k) => k !== turn.team && teams[k].some(isPresent)))
        : (turn.open ? activeTeams : null);

    const letterOf = three ? (k) => nameOf(teams[k]?.[0]).charAt(0).toUpperCase() : undefined;

    // Beim Zeichnen ist der Platz knapp: Begriff und Hauptknopf teilen sich dort eine Zeile.
    const draw = turn.type === 'DRAW';
    // Wer zeichnet, braucht jeden Millimeter für Fläche und Werkzeuge; Teamstand und Ablauf sind dann weg.
    const drawing = draw && isActor && running;
    const guessedButton = (size) => (
        <button onClick={() => finish('erraten', three ? teamOf(turn.guesser) : null)} className={`${size} ${PRIMARY}`}>
            <Check size={24} /> {grace ? 'Ja, erraten' : 'Erraten'}
        </button>
    );

    const lastEntry = [...(gameState.history || [])].reverse().find((e) => !e.host && e.n === turn.n);
    const finished = order.some((k) => (positions[k] || 0) >= goal);
    const guide = guideFor({
        stage: turn.stage, role, type: turn.type, open: !!turn.open, three, actor: actorName, team: teamName(turn.team),
        countdown, grace, isHost, askWinner: !!winnerChoices, finished,
        report: rep ? { by: nameOf(rep.by), teams: repTeams.map(teamName).join(' und '), decides: repDecides, alone: repAlone } : null,
        resultKind: turn.stage === 'REVEAL' ? lastEntry?.kind || null : null,
    });
    // Während der Runde zählt nur die Aufgabe; das Brett ist dann eingeklappt.
    const boardOpen = turn.stage === 'CHOOSE' || turn.stage === 'REVEAL';
    // Beim Wählen zeigt das Brett, wo die Figur mit 3, 4 oder 5 landen würde.
    const targets = turn.stage === 'CHOOSE' && !turn.open && !three
        ? Object.fromEntries([3, 4, 5].map((d) => [Math.min(goal, (positions[turn.team] || 0) + d), d])) : {};

    return (
        <div className={`min-h-screen bg-slate-900 bg-gradient-to-b ${typeInfo.page} to-slate-900 to-60% text-white flex flex-col items-center px-3 pt-3 sm:p-6 pb-10`}>
            <div className="w-full max-w-xl space-y-3">
                <StatusBand guide={guide} role={role} stage={turn.stage} type={typeInfo} open={!!turn.open} answerSeconds={grace && canConfirmGuess ? countToZero(turn.endsAt + ZERO_MS + GRACE_MS - now) : null} showSteps={!drawing} onHelp={() => setRulesOpen(true)} />
                {!drawing && <TeamStrip order={order} positions={positions} goal={goal} activeTeam={turn.team} myTeam={myTeam} letterOf={letterOf} nameOf={(k) => (three ? nameOf(teams[k]?.[0]) : TEAM_INFO[k].label)} onOpen={three ? undefined : () => setTeamsOpen(true)} />}
                {!three && turn.stage === 'CHOOSE' && <p className="text-center text-xs text-slate-300">Team antippen, um zu sehen, wer dabei ist.</p>}
                {turn.moved && ['CHOOSE', 'READY'].includes(turn.stage) && (
                    <p className="flex items-center justify-center gap-2 rounded-xl bg-slate-800 p-3 text-sm font-bold">
                        <Gavel size={16} className="shrink-0" aria-hidden /> Figur versetzt. Das neue Feld heißt: {typeInfo.label}.
                    </p>
                )}
                {turn.repeat && !turn.moved && ['CHOOSE', 'READY'].includes(turn.stage) && (
                    <p className="flex items-center justify-center gap-2 rounded-xl bg-slate-800 p-3 text-sm font-bold">
                        <RotateCcw size={16} className="shrink-0" aria-hidden /> Dieser Durchgang wird wiederholt, mit neuem Begriff.
                    </p>
                )}
                {['RUNNING', 'PAUSED'].includes(turn.stage) && (
                    <TimerBar remainingMs={remainingMs} totalMs={(cfg.seconds || 60) * 1000} countdownMs={countdownMs} countdownTotalMs={COUNTDOWN_MS} paused={turn.stage === 'PAUSED'} over={grace} bar={typeInfo.bar} big={running && turn.type !== 'DRAW' && !isActor && !isWatcher} />
                )}
                {turn.watchers?.length > 0 && turn.stage !== 'REVEAL' && cfg.watcher !== 'OPPONENTS' && (
                    <p className="text-sm text-slate-300">
                        <Eye size={14} className="inline mr-1" aria-hidden />{turn.watchers.map(nameOf).join(', ')} {turn.watchers.length > 1 ? 'passen' : 'passt'} auf{turn.guesser && `, ${nameOf(turn.guesser)} rät`}
                    </p>
                )}

                <ProposalBanner proposal={proposal} me={me} players={players} onVote={vote} nameOf={nameOf} />

                {notEnough && (
                    <div className="rounded-2xl bg-amber-500/15 border border-amber-500/40 p-4 text-center">
                        <p className="font-bold text-amber-300">{three ? 'Warte auf einen dritten Spieler' : 'Nur noch ein Team übrig — warte auf Mitspieler'}</p>
                        {isHost && <button onClick={hostEnd} className="mt-2 text-sm underline text-amber-200">Mit Zwischenstand beenden</button>}
                    </div>
                )}

                {turn.stage === 'PAUSED' && rep && (
                    <ReportPanel
                        reason={rep.reason}
                        teams={repTeams.map((k) => ({ key: k, name: teamName(k), vote: rep.votes?.[k] }))}
                        myTeam={myTeam}
                        alone={repAlone}
                        decides={repDecides}
                        onVote={(v) => write({ [`gameState.turn.report.votes.${myTeam}`]: v })}
                        onDecide={(valid) => decideReport(valid, 'Darsteller')}
                    />
                )}

                {/* ---- Darsteller / Aufpasser: Karte ---- */}
                {isActor && turn.stage === 'CHOOSE' && (
                    <div className="space-y-2">
                        {levelsFor(!!turn.open).map(({ level, name, fields }) => (
                            <button key={level} onClick={() => chooseDifficulty(level)} className={`w-full p-3 text-left ${PRIMARY} !justify-start gap-4`}>
                                <span className="w-9 shrink-0 text-center text-4xl tabular-nums">{level}</span>
                                <span className="min-w-0 flex-1 text-xl">{name}</span>
                                {fields && (
                                    <span className="shrink-0 text-right text-sm">
                                        <span className="mb-1 flex justify-end gap-0.5" aria-hidden>{Array.from({ length: level }, (_, i) => <span key={i} className="size-2.5 rounded-sm bg-slate-950" />)}</span>
                                        {fields}
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>
                )}

                {seesCard && (
                    <div className={`bg-slate-800 rounded-3xl text-center ${draw ? 'p-2 flex items-center gap-2' : 'p-6'}`}>
                        {isWatcher && three && !shieldHintSeen && (
                            <button onClick={() => setShieldHintSeen(true)} className="w-full mb-3 rounded-xl bg-purple-600/30 border border-purple-500/50 px-3 py-2 text-sm text-purple-100">
                                Handy abschirmen — der Rater darf nicht mitlesen. <span className="underline">Verstanden</span>
                            </button>
                        )}
                        <div className={draw ? 'min-w-0 flex-1' : ''}><FitWord word={card.word} rem={draw ? 1.25 : 2.25} /></div>
                        {draw && canConfirmGuess && !winnerChoices && guessedButton('shrink-0 min-h-12 px-4 text-lg')}
                        {turn.type === 'EXPLAIN' && card.forbidden && (
                            <div className="mt-4">
                                <p className="text-sm font-bold text-red-300 mb-2">{isActor ? 'Diese Wörter darfst du nicht sagen' : canReport ? 'Gesagt? Tippe das Wort an' : 'Tabu-Wörter'}</p>
                                <div className="flex flex-wrap justify-center gap-2">
                                    {card.forbidden.map((w) => (
                                        <button
                                            key={w}
                                            disabled={!(isWatcher && canReport)}
                                            onClick={() => report(`Tabu-Wort „${w}"`)}
                                            className="min-h-11 px-3 rounded-xl bg-red-500/20 border border-red-500/50 text-red-100 font-bold disabled:cursor-default"
                                        >
                                            {w}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {isActor && turn.stage === 'READY' && (
                    <div className="space-y-3">
                        <RuleCard type={turn.type} />
                        <button onClick={go} className={`w-full py-5 text-2xl ${PRIMARY}`}>
                            <Play size={24} /> Los
                        </button>
                    </div>
                )}
                {/* Unter den Knöpfen des Darstellers, sonst rutschen die aus dem Bild. */}
                {turn.open && ['CHOOSE', 'READY'].includes(turn.stage) && <OpenRoundCard key={turn.n} team={turn.team} teamName={teamName(turn.team)} />}
                {/* Wer nichts tun kann, sieht in der Wartezeit, was gleich erlaubt ist. */}
                {!isActor && ['CHOOSE', 'READY'].includes(turn.stage) && <RuleCard type={turn.type} />}

                {turn.stage === 'REVEAL' && (() => {
                    const e = lastEntry;
                    const notes = e ? moveNotes({
                        three, open: !!e.open, team: e.team, difficulty: e.difficulty || 0, watcherTeams: (e.watchers || []).map(teamOf).filter(Boolean),
                    }, e, e.before || {}, positions, goal, teamName) : [];
                    const stay = e && !notes.some((note) => note.team === e.team) ? stayNote(e.kind, positions[e.team] || 0) : null;
                    const next = nextUp(gameState);
                    return (
                        <div className="rounded-3xl bg-slate-800 p-5">
                            <p className="text-center text-sm text-slate-300">Der Begriff war</p>
                            <div className="mb-4 text-center motion-safe:animate-[activity-pop_450ms_ease-out_both]"><FitWord word={e?.word || card?.word || 'noch nicht gezogen'} rem={2.25} /></div>
                            {stay && (
                                <p className="mb-2 text-center text-slate-300">
                                    {stay.why} <b className={TEAM_INFO[e.team].text}>{teamName(e.team)}</b> {stay.where}
                                </p>
                            )}
                            <ul className="space-y-2">
                                {notes.map(({ team, delta, reason, pushed }) => (
                                    <li key={team} className="flex items-center gap-3 rounded-xl bg-slate-900/60 px-3 py-2">
                                        {pushed && <CornerDownRight size={20} className="-mr-1 shrink-0 text-red-400" aria-hidden />}
                                        <TeamToken team={team} size={22} letter={letterOf?.(team)} />
                                        <span className="min-w-0 flex-1">
                                            <span className="block font-bold truncate">{teamName(team)}</span>
                                            <span className="block text-sm text-slate-300">{reason}</span>
                                        </span>
                                        <span className={`text-2xl font-black tabular-nums ${delta > 0 ? 'text-green-400' : 'text-red-400'}`}>{delta > 0 ? `+${delta}` : `−${-delta}`}</span>
                                    </li>
                                ))}
                            </ul>
                            {!finished && next && (
                                <p className="mt-4 text-center text-sm text-slate-300">
                                    Als Nächstes: <b className={TEAM_INFO[next.team].text}>{nameOf(next.actor)}</b>{` mit ${TYPE_INFO[next.type].label}`}
                                </p>
                            )}
                            {isHost && (
                                <button onClick={nextTurn} className={`mt-4 w-full py-4 text-lg ${PRIMARY}`}>
                                    {finished ? 'Zum Endergebnis' : 'Nächster Zug'} <ArrowRight size={20} />
                                </button>
                            )}
                        </div>
                    );
                })()}

                {/* Ergebnis melden */}
                {turn.result && turn.stage !== 'REVEAL' && (
                    <p className="text-center text-slate-400 animate-pulse">Wird ausgewertet…</p>
                )}
                {canConfirmGuess && (
                    winnerChoices ? (
                        <div className={draw ? '' : 'bg-slate-800 rounded-2xl p-3 border border-slate-700'}>
                            <p className={draw ? 'sr-only' : 'font-bold mb-2 text-center'}>{grace ? 'Wer hat es noch rechtzeitig erraten?' : 'Wer hat zuerst richtig geraten?'}</p>
                            <div className="grid grid-cols-3 gap-2">
                                {winnerChoices.map((k) => (
                                    <button key={k} onClick={() => finish('erraten', k)} className={`min-h-12 px-1 rounded-xl border-2 ${TEAM_INFO[k].ring} bg-slate-900 font-bold truncate ${TEAM_INFO[k].text}`}>
                                        {three ? nameOf(teams[k]?.[0]) : teamName(k)}
                                    </button>
                                ))}
                                <button onClick={() => (grace ? finish('zeit') : window.confirm('Durchgang beenden? Dann hat ihn niemand erraten.') && finish('aufgegeben'))} className="min-h-12 rounded-xl bg-slate-700 font-bold">Niemand</button>
                            </div>
                        </div>
                    ) : (
                        !draw && guessedButton('w-full py-5 text-2xl')
                    )
                )}

                {/* Unter „Ja“, damit ein später Tipp auf „Erraten“ nicht auf „Nein“ landet. */}
                {grace && canConfirmGuess && !winnerChoices && (
                    <button onClick={() => finish('zeit')} className={`w-full ${SECONDARY}`}><X size={18} aria-hidden /> Nein</button>
                )}

                {/* Zeichenfläche: Darsteller malt, alle anderen sehen live zu.
                    Der Hauptknopf steht darüber, sonst rutscht er auf kleinen Handys aus dem Bild. */}
                {turn.type === 'DRAW' && ['RUNNING', 'PAUSED', 'REVEAL'].includes(turn.stage) && (
                    <ActivityCanvas
                        key={turn.n}
                        lobbyCode={lobbyCode}
                        drawKey={`${turn.n}-${turn.card}`}
                        isActor={isActor}
                        canDraw={isActor && running && !countdown && !grace && !turn.result}
                    />
                )}

                {isActor && running && !countdown && !grace && !turn.result && (
                    <div className="grid grid-cols-[1.7fr_1fr] gap-2">
                        <button onClick={skipCard} disabled={skipsLeft === 0 || remainingMs === 0} className={SECONDARY}>
                            <SkipForward size={16} /> Wort überspringen ({skipsLeft < 0 ? '∞' : skipsLeft})
                        </button>
                        <button onClick={() => window.confirm('Versuch aufgeben? Ihr rückt nicht vor.') && finish('aufgegeben')} className={SECONDARY}>
                            <Flag size={16} /> Aufgeben
                        </button>
                    </div>
                )}
                {/* Regelverstoß melden (alle Gegner) */}
                {isOpponent && running && !countdown && !turn.result && (
                    bannedMe ? (
                        <p className="text-xs text-center text-slate-500">Du hast dein Melderecht für diese Partie verloren.</p>
                    ) : canReport && (
                        reportOpen ? (
                            <div className="bg-slate-800 rounded-2xl p-3 border border-red-500/40">
                                <p className="text-sm text-slate-300 mb-2">Was ist passiert?</p>
                                <div className="flex flex-wrap gap-2">
                                    {REPORT_REASONS[turn.type].map((r) => (
                                        <button key={r} onClick={() => report(r)} className="min-h-11 px-3 rounded-xl bg-red-500/20 border border-red-500/50 text-sm font-bold">{r}</button>
                                    ))}
                                    <button onClick={() => setReportOpen(false)} aria-label="Doch nicht melden" className="min-h-11 px-3 rounded-xl bg-slate-700"><X size={16} /></button>
                                </div>
                            </div>
                        ) : (
                            <button onClick={() => setReportOpen(true)} className="mx-auto min-h-11 px-4 text-sm text-red-300 underline underline-offset-4 flex items-center justify-center gap-2">
                                <AlertTriangle size={16} /> Regelverstoß melden
                            </button>
                        )
                    )
                )}

                <details open={boardOpen} className="group rounded-3xl bg-slate-800/70 p-3">
                    <summary className="flex min-h-8 cursor-pointer list-none items-center gap-2 px-1 font-bold [&::-webkit-details-marker]:hidden">
                        <MapIcon size={18} aria-hidden /> Spielbrett
                        <ChevronDown size={18} className="ml-auto transition-transform group-open:rotate-180" aria-hidden />
                    </summary>
                    <div className="pt-3">
                        <ActivityBoard positions={positions} goal={goal} teamOrder={order} letterOf={letterOf} activeTeam={turn.team} targets={targets} startType={gameState.startType} />
                    </div>
                </details>
                {isHost && (
                    <button onClick={() => setRefereeOpen(true)} className={`w-full ${SECONDARY}`}>
                        <Gavel size={18} aria-hidden /> Schiedsrichter
                    </button>
                )}
            </div>

            {rulesOpen && <RulesDialog now={guide} type={turn.type} onClose={() => setRulesOpen(false)} />}
            {teamsOpen && <TeamsDialog order={order} teams={teams} positions={positions} goal={goal} me={me} actor={turn.actor} players={players} isPresent={isPresent} onClose={() => setTeamsOpen(false)} />}
            {refereeOpen && isHost && (
                <RefereePanel
                    onClose={() => setRefereeOpen(false)}
                    mode={cfg.referee}
                    involved={hostInvolved}
                    turn={turn}
                    order={order}
                    positions={positions}
                    goal={goal}
                    skipsLeft={perTurn ? null : gameState.skipsLeft || {}}
                    falseReports={falseReports}
                    history={gameState.history || []}
                    appliedN={gameState.appliedN}
                    players={players}
                    three={three}
                    proposal={proposal}
                    teamName={teamName}
                    nameOf={nameOf}
                    teamOf={teamOf}
                    resultLabel={RESULT_LABEL}
                    resultNameOf={resultNameOf}
                    onCorrection={correction}
                    onPause={hostPause}
                    onResume={hostResume}
                    onAbort={hostAbort}
                    repeat={repeat && { live: ['RUNNING', 'PAUSED'].includes(turn.stage), text: `${nameOf(repeat.turn.actor)}${three ? '' : ` (${teamName(repeat.turn.team)})`}, ${TYPE_INFO[repeat.turn.type].label}` }}
                    onRepeat={() => { setRefereeOpen(false); repeatNow(`Host lässt den Durchgang von ${nameOf(repeat.turn.actor)} (${teamName(repeat.turn.team)}) wiederholen`); }}
                    onEnd={hostEnd}
                    onAssign={assignSpectator}
                />
            )}
        </div>
    );
}
