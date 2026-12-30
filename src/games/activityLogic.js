/**
 * Activity — reine Spiellogik ohne React und ohne Kartendaten, damit
 * scripts/verify-activity-logic.mjs sie direkt unter Node prüfen kann.
 * Eigene Datei auch wegen react-refresh (nur Komponenten-Exporte in .jsx).
 */

/** Darstellungsarten in der Reihenfolge, in der sie sich auf dem Brett abwechseln. */
export const TYPES = ['DRAW', 'MIME', 'EXPLAIN'];

export const MIN_PLAYERS = 3;
export const FIELDS_PER_AREA = 8;

// Offene Runde in Team-Partien (Häufigkeit: cfg.openChance in Prozent). Zahlen aus einer Sekundärquelle — die
// Originalanleitung ließ sich nicht maschinell lesen. Hier anpassen.
export const OPEN_OWN = 6;     // eigenes Team errät zuerst
export const OPEN_OTHER = 4;   // fremdes Team errät zuerst …
export const OPEN_ACTOR = 2;   // … und das Darsteller-Team bekommt trotzdem das
// Drei-Spieler-Modus: Rater bekommt die Stufe, der Darsteller Stufe minus das hier.
export const THREE_ACTOR_MALUS = 1;
/** Aufpasser im Drei-Spieler-Modus, wenn der Versuch an Zeit/Regelverstoß scheitert. */
export const WATCHER_BONUS = 1;

/** Nach 2 unberechtigten Meldungen ist das Melderecht weg. */
export const MAX_FALSE_REPORTS = 2;
/** Protokoll-Länge, damit der gameState klein bleibt. */
export const HISTORY_LIMIT = 20;

export const TEAM_KEYS = ['red', 'blue', 'green', 'yellow'];

/** Darstellungsart eines Feldes. Für das Startfeld (0) lost jede Partie eine eigene aus, s. typeFor. */
export const typeAt = (pos) => TYPES[pos % TYPES.length];

/** Fisher-Yates ohne Mutation. */
export function shuffled(list, random = Math.random) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/** Spieler gleichmäßig auf `count` Teams verteilen. */
export function dealTeams(ids, count, random = Math.random) {
    const teams = Object.fromEntries(TEAM_KEYS.slice(0, count).map((k) => [k, []]));
    shuffled(ids, random).forEach((id, i) => teams[TEAM_KEYS[i % count]].push(id));
    return teams;
}

/**
 * Nächste Karte aus einem Stapel ziehen. Ist er leer, wird neu gemischt —
 * so, dass die zuletzt gezogene Karte nicht gleich wieder oben liegt.
 * Rückgabe: { index, deck } mit dem fortgeschriebenen Stapel.
 */
export function drawFromDeck(deck, poolSize, random = Math.random, avoid = () => false) {
    let order = [...(deck?.order || [])];
    let ptr = deck?.ptr || 0;
    if (order.length !== poolSize || ptr >= order.length) {
        const last = order[ptr - 1];
        order = shuffled([...Array(poolSize).keys()], random);
        if (order.length > 1 && order[0] === last) [order[0], order[1]] = [order[1], order[0]];
        ptr = 0;
    }
    // Erste nicht zu meidende Karte nach vorn holen; die übersprungenen bleiben im Stapel.
    // Sind alle restlichen zu meiden, eben die nächste.
    let i = ptr;
    while (i < order.length && avoid(order[i])) i++;
    if (i < order.length) [order[ptr], order[i]] = [order[i], order[ptr]];
    return { index: order[ptr], deck: { order, ptr: ptr + 1 } };
}

/** Art des Versuchs: auf dem Startfeld die für die Partie ausgeloste (für alle Teams gleich), sonst die des Feldes. */
export const typeFor = (position, startType) => (position === 0 && startType ? startType : typeAt(position));

/**
 * Spieler einem Team zuweisen. Steht ein einzelner schon dort, kommt er wieder heraus.
 * Alle anderen Teams verlieren die Zugewiesenen.
 */
export function assignTo(teams, ids, team) {
    const remove = ids.length === 1 && teams[team].includes(ids[0]);
    const next = Object.fromEntries(Object.entries(teams).map(([k, m]) => [k, m.filter((id) => !ids.includes(id))]));
    if (!remove) next[team] = [...next[team], ...ids];
    return next;
}

/** Felder, mit denen jeder Versuch beginnt. */
export const freshTurn = {
    stage: 'CHOOSE', difficulty: null, card: null, reporters: {}, report: null, reportLog: [], result: null, hold: false,
};

/** Nächstes Team in der Reihenfolge, das gerade spielen kann, oder null. */
export function nextTeam(order, current, canPlay) {
    const start = order.indexOf(current);
    for (let s = 1; s <= order.length; s++) {
        const k = order[(start + s) % order.length];
        if (canPlay(k)) return k;
    }
    return null;
}

/** Wer am seltensten dran war, bei Gleichstand der Zufall. */
export function leastUsed(ids, counts, random = Math.random) {
    if (ids.length === 0) return null;
    const min = Math.min(...ids.map((id) => counts[id] || 0));
    const pool = ids.filter((id) => (counts[id] || 0) === min);
    return pool[Math.floor(random() * pool.length)];
}

/**
 * Aufpasser für einen Versuch bestimmen (nur der Host ruft das auf).
 *  - three: Drei-Spieler-Modus, nur bei Erklären ein Aufpasser, der andere
 *    ist Alleinrater.
 *  - offene Runde: genau ein Aufpasser, und auch nur bei Erklären.
 * Rückgabe: { watchers: [ids], guesser: id|null }
 */
export function pickWatchers({ mode, three, open, type, actorTeam, teams, present, watchCount, teamWatchCount }, random = Math.random) {
    const none = { watchers: [], guesser: null };
    if (mode === 'NONE') return none;
    const opponentTeams = Object.keys(teams).filter((k) => k !== actorTeam && teams[k].some(present));
    const opponents = opponentTeams.flatMap((k) => teams[k].filter(present));

    if (three) {
        if (type !== 'EXPLAIN' || opponents.length < 2) return none;
        const watcher = leastUsed(opponents, watchCount, random);
        return { watchers: [watcher], guesser: opponents.find((id) => id !== watcher) };
    }
    if (open) {
        return type === 'EXPLAIN' ? { watchers: [leastUsed(opponents, watchCount, random)].filter(Boolean), guesser: null } : none;
    }
    if (mode === 'OPPONENTS') return { watchers: opponents, guesser: null };
    if (mode === 'ONE_TEAM') {
        const team = leastUsed(opponentTeams, teamWatchCount, random);
        return { watchers: team ? teams[team].filter(present) : [], guesser: null };
    }
    // ONE_PLAYER
    return { watchers: [leastUsed(opponents, watchCount, random)].filter(Boolean), guesser: null };
}

/**
 * Feldbewegungen eines Versuchs als Liste [teamKey, felder] in der
 * Reihenfolge, in der sie gezogen werden.
 * result: { kind, winner } — winner ist bei offener Runde / Drei-Spieler-
 * Modus das Team (bzw. der Spieler-Team-Schlüssel), das zuerst erraten hat.
 */
export function movesFor(info, result) {
    const { three, open, team, difficulty: d, watcherTeams = [] } = info;
    const moves = [];
    if (result.kind === 'erraten') {
        if (three) {
            if (result.winner && result.winner !== team) moves.push([result.winner, d], [team, d - THREE_ACTOR_MALUS]);
        } else if (!open) {
            moves.push([team, d]);
        } else if (result.winner === team) {
            moves.push([team, OPEN_OWN]);
        } else if (result.winner) {
            moves.push([result.winner, OPEN_OTHER], [team, OPEN_ACTOR]);
        }
    } else if (three && (result.kind === 'zeit' || result.kind === 'regelverstoss')) {
        watcherTeams.forEach((t) => moves.push([t, WATCHER_BONUS]));
    }
    return moves.filter(([, n]) => n > 0);
}

/**
 * Bewegungen anwenden. Landet eine Figur auf einem Feld, auf dem schon fremde Figuren
 * stehen, rutschen diese ein Feld zurück und schieben dort Stehende genauso weiter. Nie
 * vom oder auf dem Start, nie auf dem Ziel, nicht im Drei-Spieler-Modus. Über das Ziel hinaus
 * wird weitergezählt: Wer mehr Felder darüber ist, gewinnt.
 * `pushes` hält in Reihenfolge fest, wer wen von welchem Feld geschoben hat.
 */
export function traceMoves(before, moves, goal, three) {
    const pos = { ...before };
    const pushes = [];
    for (const [mover, n] of moves) {
        pos[mover] = (pos[mover] || 0) + n;
        if (three || pos[mover] >= goal) continue;
        let by = [mover];
        for (let field = pos[mover]; field > 0 && by.length; field--) {
            const pushed = Object.keys(pos).filter((k) => pos[k] === field && !by.includes(k));
            pushed.forEach((team) => {
                pushes.push({ team, by: by[0], from: field });
                pos[team] = field - 1;
            });
            by = pushed;
        }
    }
    return { pos, pushes };
}
export const applyMoves = (before, moves, goal, three) => traceMoves(before, moves, goal, three).pos;

/**
 * Durchgang wiederholen: gleiche Person, neuer Begriff. Die Art richtet sich nach dem Feld, auf dem
 * die Figur dann steht (der Host kann sie inzwischen versetzt haben). Läuft gerade einer,
 * fängt dieser neu an. Sonst wird der zuletzt gewertete zurückgenommen (Figuren wie davor);
 * ein schon ausgeloster, noch nicht gestarteter Zug kommt danach dran.
 * Rückgabe: neue gameState-Teilwerte oder null, wenn es nichts zu wiederholen gibt.
 */
export function repeatTurn({ turn, positions, history = [], appliedN, actorCount = {}, startType, times }) {
    if (!turn || (turn.result && turn.stage !== 'REVEAL')) return null;
    const live = turn.stage === 'RUNNING' || turn.stage === 'PAUSED';
    const entry = live ? null : history.find((e) => !e.host && e.n === appliedN);
    if (!live && !entry) return null;
    const { team, actor, open, watchers = [], guesser = null } = live ? turn : entry;
    const pos = live ? positions : entry.before;
    const type = typeFor(pos[team] || 0, startType);
    const dropsNext = !live && turn.stage !== 'REVEAL';
    return {
        turn: { ...freshTurn, n: turn.n + 1, team, actor, type, open, watchers, guesser, repeat: true },
        positions: pos,
        times: live ? times || {} : withTime(times, team, entry.n, null),
        history: history.filter((e) => e !== entry),
        actorCount: dropsNext ? { ...actorCount, [turn.team]: Math.max(0, (actorCount[turn.team] || 0) - 1) } : actorCount,
    };
}

/**
 * Meldung klären: Nur das darstellende und das meldende Team antworten, je einmal
 * ('VIOLATION' | 'OK' | 'REPEAT'). Gleiche Antwort gilt, verschiedene heißt wiederholen.
 * Unbeteiligte Teams zählen nicht mit, sie hätten einen Vorteil davon. null = noch offen.
 */
export function settleReport(votes, actorTeam, reporterTeam) {
    const a = votes?.[actorTeam];
    const b = votes?.[reporterTeam];
    if (!a || !b) return null;
    return a === b ? a : 'REPEAT';
}

/** Was ein Durchgang für den Zeitvergleich zählt: nur Erratenes ist schneller als die volle Zeit. null = zählt nicht. */
export const turnTime = (kind, ms, limitMs) => (kind === 'abgebrochen' ? null : kind === 'erraten' ? ms : limitMs);

/** Zeiten je Team und Durchgang: { team: { n: ms } }. null nimmt den Durchgang wieder heraus. */
export function withTime(times, team, n, ms) {
    const { [n]: _old, ...rest } = times?.[team] || {};
    return { ...times, [team]: ms === null ? rest : { ...rest, [n]: ms } };
}

/** Schnitt statt Summe, weil nicht jedes Team gleich oft dran war. */
export function averageTime(times, team) {
    const list = Object.values(times?.[team] || {});
    return list.length ? list.reduce((a, b) => a + b) / list.length : null;
}

/** Plätze { team: Platz }. Bei gleich vielen Feldern teilt man sich den Platz, mit byTime gewinnt der schnellere Schnitt. */
export function rankTeams(order, positions, times, byTime) {
    const pos = (k) => positions[k] || 0;
    const avg = (k) => averageTime(times, k) ?? Infinity;
    const better = (a, b) => pos(a) > pos(b) || (byTime && pos(a) === pos(b) && avg(a) < avg(b));
    return Object.fromEntries(order.map((k) => [k, 1 + order.filter((o) => better(o, k)).length]));
}

/** Platz bei Gleichstand teilen (wie in allen Engines mit Rangliste). */
export function rankOf(value, values) {
    return values.filter((v) => v > value).length + 1;
}

/** 5/3/1 globale Punkte für Platz 1–3. */
export const globalPointsFor = (rank) => (rank === 1 ? 5 : rank === 2 ? 3 : rank === 3 ? 1 : 0);
