import { doc, updateDoc, arrayUnion } from '../lib/firestoreBridge';
import { serverNowMs } from '../lib/supabase';
import type { LegacyPatch, LobbyView } from '../lib/legacyPatch';
import { DEFAULT_PACKS, WORD_PACKS } from '../constants/codenamesWords';
import { createRestartGameState } from '../constants/gameSetup';
import CodenamesPlay from './CodenamesPlay';
import CodenamesResult from './CodenamesResult';
import CodenamesSetup from './CodenamesSetup';
import {
    buildBoard, currentTeams, joinPatch, replay,
    type Lineup, type Marks, type Move, type PlayState, type Setup, type Team, type TeamState,
} from './codenamesLogic';

/**
 * Codenames. Phasen TEAM_SETUP -> PLAYING. Ab dem Start steht fest, was auf dem Spielfeld liegt; alles Weitere ist die
 * Liste `moves`, aus der jedes Handy denselben Stand berechnet (`replay`), auch das Ende. Deshalb darf gleichzeitig
 * getippt werden. Wie bei allen Engines bis zu den Supabase-Phasen liegen die Farben offen im gameState.
 */
interface CodenamesState extends TeamState, Partial<PlayState> {
    phase?: string;
    setup?: Setup;
    pinnedWords?: string[];
    customWords?: string[];
    usedWords?: string[];
    marks?: Marks;
    /** Einteilung ab dem Start. Ein verspäteter Tipp auf „Chef werden“ ändert nur noch `picks`/`spymasters`. */
    lineup?: Lineup;
}
interface Props {
    lobby: LobbyView;
    user: { uid: string };
    isHost: boolean;
    db: unknown;
    updateLobbyStatus: (status: string | null, game?: string | null, extra?: LegacyPatch) => Promise<void>;
}

const WIN_POINTS = 5;

export default function CodenamesEngine({ lobby, user, isHost, db, updateLobbyStatus }: Props) {
    const { players } = lobby;
    const gs = lobby.gameState as CodenamesState;
    const { setup = {}, pinnedWords = [], customWords = [], usedWords = [] } = gs;
    const write = (patch: LegacyPatch) => updateDoc(doc(db, 'lobbies', lobby.id), patch);

    // BOARD_SETUP schreibt nur noch eine ältere App-Version, der zweite Schritt ist entfallen.
    if (gs.phase === 'TEAM_SETUP' || gs.phase === 'BOARD_SETUP') {
        const lineup = currentTeams(gs, players);
        const packs = setup.packs ?? DEFAULT_PACKS;
        const start = async () => {
            if (!isHost) return;
            const startingTeam: Team = Math.random() < 0.5 ? 'red' : 'blue';
            const [first = [], ...others] = WORD_PACKS.filter((pack) => packs.includes(pack.id)).map((pack) => pack.words);
            // Nicht angepinnte eigene Wörter mischen sich unter ein Paket, als eigenes Paket kämen sie fast sicher.
            const board = buildBoard({ pools: [[...first, ...customWords], ...others], pinned: pinnedWords, used: usedWords, startingTeam });
            await write({
                'gameState.phase': 'PLAYING',
                'gameState.lineup': lineup,
                // Für „Nochmal“ und „Zu den Spieleinstellungen“.
                'gameState.teams': lineup.teams,
                'gameState.spymasters': lineup.spymasters,
                'gameState.board': board,
                'gameState.startingTeam': startingTeam,
                'gameState.startedAt': serverNowMs(),
                'gameState.moves': [],
                'gameState.marks': {},
                'gameState.usedWords': [...new Set([...usedWords, ...board.map((card) => card.word)])],
            });
        };
        return (
            <CodenamesSetup
                players={players}
                me={user.uid}
                isHost={isHost}
                lineup={lineup}
                packs={packs}
                setup={setup}
                pinnedWords={pinnedWords}
                customWords={customWords}
                onJoin={(team, chief) => { void write(joinPatch(user.uid, team, chief)); }}
                onSetup={(key, value) => { if (isHost) void write({ [`gameState.setup.${key}`]: value }); }}
                onWords={(words) => {
                    if (isHost) void write(Object.fromEntries(Object.entries(words).map(([key, value]) => [`gameState.${key}`, value])));
                }}
                onStart={start}
            />
        );
    }

    if (!gs.board || !gs.startingTeam) return null;

    const lineup: Lineup = gs.lineup ?? {
        teams: { red: gs.teams?.red ?? [], blue: gs.teams?.blue ?? [] },
        spymasters: { red: gs.spymasters?.red ?? null, blue: gs.spymasters?.blue ?? null },
    };
    const round = replay(gs as PlayState);

    if (round.winner) {
        const winners = lineup.teams[round.winner];
        const finish = async (again: boolean) => {
            const points: LegacyPatch = lobby.settings?.globalLeaderboard ? {
                players: players.map((p) => (winners.includes(p.id) ? { ...p, globalScore: (p.globalScore ?? 0) + WIN_POINTS } : p)),
            } : {};
            if (again) await updateLobbyStatus(null, null, { ...points, gameState: createRestartGameState('CODENAMES', gs) });
            // ACHTUNG: status 'LOBBY_WAITING' verwirft alle gameState-Keys desselben Patches.
            else await updateLobbyStatus('LOBBY_WAITING', null, { ...points, gameState: {} });
        };
        return <CodenamesResult board={gs.board} round={round} isHost={isHost} onFinish={finish} />;
    }

    return (
        <CodenamesPlay
            players={players}
            me={user.uid}
            isHost={isHost}
            board={gs.board}
            round={round}
            lineup={lineup}
            setup={setup}
            marks={gs.marks}
            onMove={(move: Move) => write({ 'gameState.moves': arrayUnion(move) })}
            onMark={(cards) => { void write({ [`gameState.marks.${user.uid}`]: { turn: round.turn, cards } }); }}
        />
    );
}
