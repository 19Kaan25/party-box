import { expect, test, vi } from 'vitest';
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
    render(<LobbyWaitingScreen authLogic={{ userData: {} }} onOpenProfile={vi.fn()} onOpenAuth={vi.fn()} onOpenFriends={vi.fn()} badgeCount={0} friendRequestCount={0} inviteCount={0}
        friendsLogic={{}} currentLobby={lobby} onlineIds={new Set(['host', 'me'])} copied={false} user={{ uid: 'host' }} isHost {...handlers} {...props} />);
    return handlers;
}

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

test('Einladen öffnet die Freundesliste', async () => {
    const onOpenFriends = vi.fn();
    renderScreen({ onOpenFriends });
    await userEvent.click(screen.getByRole('button', { name: 'Einladen' }));
    expect(onOpenFriends).toHaveBeenCalled();
});

const withAccount = { ...lobby, players: [lobby.players[0], { ...lobby.players[1], username: 'Bart', discriminator: '1234' }] };
const friendsLogic = { friends: [], incoming: [], outgoing: [], sendRequest: vi.fn() };

test('Mitspieler mit Account lassen sich als Freund hinzufügen', async () => {
    renderScreen({ currentLobby: withAccount, friendsLogic, user: { uid: 'host', isAnonymous: false } });
    await userEvent.click(screen.getByRole('button', { name: 'Freund hinzufügen' }));
    expect(friendsLogic.sendRequest).toHaveBeenCalledWith('Bart#1234');
});

test('ohne eigenen Account führt „Freund hinzufügen“ zur Registrierung', async () => {
    const onOpenFriends = vi.fn();
    friendsLogic.sendRequest.mockClear();
    renderScreen({ currentLobby: withAccount, friendsLogic, onOpenFriends, user: { uid: 'host', isAnonymous: true } });
    await userEvent.click(screen.getByRole('button', { name: 'Freund hinzufügen' }));
    expect(onOpenFriends).toHaveBeenCalled();
    expect(friendsLogic.sendRequest).not.toHaveBeenCalled();
});

test('nach der Anfrage steht dort „Angefragt“', () => {
    renderScreen({ currentLobby: withAccount, friendsLogic: { ...friendsLogic, outgoing: [{ id: 'me' }] }, user: { uid: 'host', isAnonymous: false } });
    expect(screen.getByText('Angefragt')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Freund hinzufügen' })).not.toBeInTheDocument();
});
