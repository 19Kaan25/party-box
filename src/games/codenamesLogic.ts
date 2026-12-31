/** Codenames: Teams, Chefs und was zum Start fehlt, ohne React. */
import type { LegacyPatch, LobbyPlayer } from '../lib/legacyPatch';

export type Team = 'red' | 'blue';
export const TEAMS: Team[] = ['red', 'blue'];
export const TEAM_NAMES: Record<Team, string> = { red: 'Team Rot', blue: 'Team Blau' };
export const MIN_PLAYERS = 4;
export const MAX_PINNED = 25;
/** Eine Karte ist auf dem Handy nur rund 60 px breit. */
export const MAX_WORD = 16;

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
