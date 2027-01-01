/** Codenames: Teams, Spielfeld und Spielverlauf, ohne React. */
import type { LegacyPatch, LobbyPlayer } from '../lib/legacyPatch';
import { shuffleArray } from '../utils/helpers';

export type Team = 'red' | 'blue';
export const TEAMS: Team[] = ['red', 'blue'];
export const TEAM_NAMES: Record<Team, string> = { red: 'Team Rot', blue: 'Team Blau' };
export const MIN_PLAYERS = 4;
export const MAX_PINNED = 25;
/** Eine Karte ist auf dem Handy nur rund 60 px breit. */
export const MAX_WORD = 16;
export const MAX_CLUE = 24;
const CARDS = 25;

/** Einteilung im Format des laufenden Spiels. */
export interface Lineup { teams: Record<Team, string[]>; spymasters: Record<Team, string | null> }
export interface TeamState {
    /** Eigener Eintrag je Person, nur aus den Einstellungen. Geht der Einteilung in `teams` vor. */
    picks?: Record<string, { team: Team; chief: boolean }>;
    /** Einteilung der letzten Partie oder einer älteren App-Version. */
    teams?: Partial<Record<Team, string[]>>;
    /** Ein Platz je Team: Wer ihn zuletzt beansprucht, hat ihn. */
    spymasters?: Partial<Record<Team, string | null>>;
}

export function currentTeams({ picks, teams, spymasters }: TeamState, players: Pick<LobbyPlayer, 'id'>[]): Lineup {
    const entryOf = (id: string) => picks?.[id] ?? { team: TEAMS.find((t) => teams?.[t]?.includes(id)), chief: true };
    const membersOf = (team: Team) => players.map((p) => p.id).filter((id) => entryOf(id).team === team);
    const chiefOf = (team: Team) => membersOf(team).find((id) => id === spymasters?.[team] && entryOf(id).chief) ?? null;
    return {
        teams: { red: membersOf('red'), blue: membersOf('blue') },
        spymasters: { red: chiefOf('red'), blue: chiefOf('blue') },
    };
}

/** Schreibt nur den eigenen Eintrag. Die ganze Teamliste zu schreiben, warf gleichzeitig Beigetretene wieder heraus. */
export function joinPatch(uid: string, team: Team, chief: boolean): LegacyPatch {
    return { [`gameState.picks.${uid}`]: { team, chief }, ...(chief && { [`gameState.spymasters.${team}`]: uid }) };
}

/** Was zum Start noch fehlt, null = es kann losgehen. */
export function startBlock(players: Pick<LobbyPlayer, 'id' | 'name'>[], { teams, spymasters }: Lineup): string | null {
    if (players.length < MIN_PLAYERS) return `Ihr braucht mindestens ${MIN_PLAYERS} Spieler.`;
    const missing = withoutTeam(players, teams);
    if (missing.length > 0) return `Noch in keinem Team: ${missing.join(', ')}`;
    for (const team of TEAMS) {
        if (!spymasters[team]) return `${TEAM_NAMES[team]} braucht einen Chef.`;
        if (teams[team].length < 2) return `${TEAM_NAMES[team]} braucht einen Ermittler.`;
    }
    return null;
}

export const withoutTeam = (players: Pick<LobbyPlayer, 'id' | 'name'>[], teams: Lineup['teams']) =>
    players.filter((p) => !TEAMS.some((t) => teams[t].includes(p.id))).map((p) => p.name);

export type Color = Team | 'neutral' | 'black';
export interface BoardCard { word: string; color: Color }

/** Schreibweise egal: Lobbys aus der alten App-Version haben „FUSS“ statt „Fuß“ angepinnt. */
export const wordKey = (word: string) => word.trim().toLocaleUpperCase('de-DE');

/** Angepinnte Wörter plus reihum je eins aus jedem Paket, damit ein großes Paket die kleinen nicht verdrängt. */
export function buildBoard({ pools, pinned, used, startingTeam }: {
    pools: string[][]; pinned: string[]; used: string[]; startingTeam: Team;
}): BoardCard[] {
    const played = new Set(used.map(wordKey));
    const words = new Map(pinned.map((word) => [wordKey(word), word]));
    const stacks = shuffleArray(pools).map((pool) => {
        const mixed = shuffleArray(pool);
        // Genommen wird von hinten: gespielte Wörter erst, wenn das Paket keine neuen mehr hat.
        return [...mixed.filter((w) => played.has(wordKey(w))), ...mixed.filter((w) => !played.has(wordKey(w)))];
    });
    while (words.size < CARDS && stacks.some((stack) => stack.length > 0)) {
        for (const stack of stacks) {
            let word = stack.pop();
            while (word && words.has(wordKey(word))) word = stack.pop();
            if (word && words.size < CARDS) words.set(wordKey(word), word);
        }
    }
    const colors = shuffleArray<Color>([
        ...Array<Color>(9).fill(startingTeam), ...Array<Color>(8).fill(otherTeam(startingTeam)), ...Array<Color>(7).fill('neutral'), 'black',
    ]);
    return shuffleArray([...words.values()]).slice(0, CARDS).map((word, i) => ({ word, color: colors[i] }));
}

export const otherTeam = (team: Team): Team => (team === 'red' ? 'blue' : 'red');

/**
 * Jede Aktion wird nur an `gameState.moves` angehängt (arrayUnion, der Server reiht sie ein) und gilt für den Zug,
 * in dem sie getippt wurde. So überschreibt kein Handy das andere, und Verspätetes fällt in `replay` heraus.
 */
export type Move =
    | { type: 'clue'; turn: number; word: string; count: number | null; by: string; at: number }
    | { type: 'reveal'; turn: number; card: number; by: string; at: number }
    | { type: 'end'; turn: number; by: string; at: number }
    | { type: 'timeout'; turn: number; at: number };

export interface PlayState { board: BoardCard[]; startingTeam: Team; startedAt?: number; moves?: Move[] }
/** `count` null = ∞. */
export interface ClueEntry { team: Team; word: string; count: number | null; found: number }
export interface Round {
    /** Ab 1, jeder Teamwechsel zählt weiter. */
    turn: number;
    team: Team;
    /** null = der Chef ist dran, sonst die Ermittler. `guesses` = Tipps, die noch gehen. */
    clue: { word: string; count: number | null; guesses: number } | null;
    /** Serverzeit, seit der Chef bzw. die Ermittler dran sind. */
    since: number | null;
    /** Kartennummer → Team, das sie aufgedeckt hat. */
    revealed: Record<number, Team>;
    left: Record<Team, number>;
    clues: ClueEntry[];
    winner: Team | null;
    reason: 'black' | 'words' | null;
}

export function replay({ board, startingTeam, startedAt, moves = [] }: PlayState): Round {
    const count = (team: Team) => board.filter((card) => card.color === team).length;
    const round: Round = {
        turn: 1, team: startingTeam, clue: null, since: startedAt ?? null, revealed: {},
        left: { red: count('red'), blue: count('blue') }, clues: [], winner: null, reason: null,
    };
    const passOn = (at: number) => {
        round.turn += 1;
        round.team = otherTeam(round.team);
        round.clue = null;
        round.since = at;
    };
    for (const move of moves) {
        if (round.winner) break;
        if (move.turn !== round.turn) continue;
        if (move.type === 'clue') {
            if (round.clue) continue;
            // Bei 0 und ∞ gibt es keine Grenze.
            round.clue = { word: move.word, count: move.count, guesses: move.count ? move.count + 1 : Infinity };
            round.clues.push({ team: round.team, word: move.word, count: move.count, found: 0 });
            round.since = move.at;
            continue;
        }
        if (!round.clue) continue;
        if (move.type !== 'reveal') {
            passOn(move.at);
            continue;
        }
        const color = board[move.card]?.color;
        if (!color || round.revealed[move.card]) continue;
        round.revealed[move.card] = round.team;
        if (color === 'black') {
            round.winner = otherTeam(round.team);
            round.reason = 'black';
            continue;
        }
        if (color !== 'neutral') {
            round.left[color] -= 1;
            if (round.left[color] === 0) {
                round.winner = color;
                round.reason = 'words';
            }
        }
        if (color === round.team) {
            round.clues[round.clues.length - 1].found += 1;
            round.clue.guesses -= 1;
        }
        if (!round.winner && (color !== round.team || round.clue.guesses === 0)) passOn(move.at);
    }
    return round;
}

export interface Setup {
    packs?: string[];
    /** 0 oder nicht gesetzt = ohne Zeit. */
    chiefSeconds?: number;
    agentSeconds?: number;
    /** Hinweise mit 0 und ∞, laut Anleitung „für Experten“. */
    expertClues?: boolean;
}

/** Sekunden bis zum Ablauf, null = gerade läuft keine Zeit. */
export function timeLeft(round: Round, { chiefSeconds, agentSeconds }: Setup, now: number): number | null {
    const seconds = round.clue ? agentSeconds : chiefSeconds;
    if (!seconds || round.since === null || round.winner) return null;
    return Math.max(0, Math.ceil((round.since + seconds * 1000 - now) / 1000));
}

/** Jeder schreibt nur seinen Eintrag. Gilt für einen Zug, deshalb muss niemand aufräumen. */
export type Marks = Record<string, { turn: number; cards: number[] }>;

/** Kartennummer → wer aus `team` sie in diesem Zug vorgemerkt hat. */
export function marksOf(marks: Marks | undefined, turn: number, team: string[]): Record<number, string[]> {
    const byCard: Record<number, string[]> = {};
    for (const id of team) {
        const mine = marks?.[id];
        if (mine?.turn === turn) for (const card of mine.cards) (byCard[card] ??= []).push(id);
    }
    return byCard;
}

/** Warum ein Hinweis nicht geht, null = in Ordnung. */
export function clueProblem(word: string, board: BoardCard[], revealed: Round['revealed']): string | null {
    const same = board.find((card, i) => !revealed[i] && wordKey(card.word) === wordKey(word));
    return same ? `„${same.word}“ steht auf dem Spielfeld.` : null;
}
