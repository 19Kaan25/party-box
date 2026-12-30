import { afterEach, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import WelcomeScreen from './WelcomeScreen';

vi.mock('../auth/AuthMenu', () => ({ default: () => null }));

function renderScreen(props = {}) {
    const handlers = {
        setPlayerName: vi.fn(),
        handleCreateLobby: vi.fn(),
        handleJoinLobby: vi.fn((e?: Event) => { e?.preventDefault(); return Promise.resolve(true); }),
    };
    render(<WelcomeScreen authLogic={{}} onOpenProfile={vi.fn()} badgeCount={0} friendRequestCount={0} inviteCount={0} errorMsg="" playerName="Ben" {...handlers} {...props} />);
    return handlers;
}

afterEach(() => window.history.replaceState(null, '', '/'));

test('tritt mit dem eingetippten Code bei', async () => {
    const { handleJoinLobby } = renderScreen();
    await userEvent.type(screen.getByLabelText('Lobby-Code'), 'k7rm');
    await userEvent.click(screen.getByRole('button', { name: 'Beitreten' }));
    expect(handleJoinLobby).toHaveBeenCalledWith(expect.anything(), 'K7RM');
});

test('ein Einladungslink füllt den Code aus und verschwindet nach dem Beitritt aus der Adresse', async () => {
    window.history.replaceState(null, '', '/?lobby=k7rm&x=1');
    renderScreen();
    expect(screen.getByLabelText('Lobby-Code')).toHaveValue('K7RM');
    await userEvent.click(screen.getByRole('button', { name: 'Beitreten' }));
    expect(window.location.search).toBe('?x=1');
});

test('nach einem fehlgeschlagenen Beitritt bleibt der Link stehen', async () => {
    window.history.replaceState(null, '', '/?lobby=K7RM');
    renderScreen({ handleJoinLobby: vi.fn((e: Event) => { e.preventDefault(); return Promise.resolve(false); }) });
    await userEvent.click(screen.getByRole('button', { name: 'Beitreten' }));
    expect(window.location.search).toBe('?lobby=K7RM');
});

test('meldet Fehler hörbar', () => {
    renderScreen({ errorMsg: 'Lobby nicht gefunden.' });
    expect(screen.getByRole('alert')).toHaveTextContent('Lobby nicht gefunden.');
});
