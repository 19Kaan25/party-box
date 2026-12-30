import { afterEach, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LobbyWaitingScreen from './LobbyWaitingScreen';
import { GAMES } from '../../constants/games';

vi.mock('../auth/AuthMenu', () => ({ default: () => null }));

const lobby = {
    id: 'K7RM', hostId: 'host', settings: { globalLeaderboard: false },
    players: [
        { id: 'host', name: 'Anna', isHost: true, globalScore: 0 },
        { id: 'me', name: 'Bartholomaeus-Anna12', isHost: false, globalScore: 3 },
    ],
};

function renderScreen(props = {}) {
    const handlers = { updateLobbyStatus: vi.fn(), promotePlayer: vi.fn(), kickPlayer: vi.fn(), leaveLobby: vi.fn(), copyToClipboard: vi.fn() };
    render(<LobbyWaitingScreen authLogic={{ userData: {} }} onOpenProfile={vi.fn()} badgeCount={0} friendRequestCount={0} inviteCount={0}
        friendsLogic={{}} currentLobby={lobby} onlineIds={new Set(['host', 'me'])} copied={false} user={{ uid: 'host' }} isHost {...handlers} {...props} />);
    return handlers;
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

test('der Host öffnet ein Spiel per Knopf in dessen Einstellungen', async () => {
    const { updateLobbyStatus } = renderScreen();
    await userEvent.click(screen.getByRole('button', { name: 'Tabu' }));
    expect(updateLobbyStatus).toHaveBeenCalledWith('GAME_IN_PROGRESS', 'TABU', { gameState: { phase: 'SETUP' } });
});

test('jede Kachel nennt die Mindestspielerzahl', () => {
    renderScreen();
    expect(screen.getAllByText(/^ab \d Spielern$/)).toHaveLength(GAMES.length);
});

test('Gäste sehen einmal, dass der Host auswählt, und keine Spiel-Knöpfe', () => {
    renderScreen({ isHost: false, user: { uid: 'me' } });
    expect(screen.getAllByText(/Host sucht/)).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Tabu' })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
});

test('Gesamtpunkte sind ein Schalter', async () => {
    const { updateLobbyStatus } = renderScreen();
    const toggle = screen.getByRole('switch', { name: /Gesamtpunkte/ });
    expect(toggle).not.toBeChecked();
    await userEvent.click(toggle);
    expect(updateLobbyStatus).toHaveBeenCalledWith(null, null, { settings: { globalLeaderboard: true } });
});

test('Einladen teilt den Link mit dem Code', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { share }));
    renderScreen();
    await userEvent.click(screen.getByRole('button', { name: 'Einladen' }));
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: `${window.location.origin}/?lobby=K7RM` }));
});
