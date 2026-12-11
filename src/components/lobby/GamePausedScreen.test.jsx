// Vorlage für Komponententests: Daten und Callbacks kommen als Props, also keine
// Datenbank und kein Netzwerk. Getestet wird, was der Spieler sieht und anklickt.
import { describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import GamePausedScreen from './GamePausedScreen.jsx';

const lobby = {
    id: 'K4ZP',
    hostId: 'host',
    currentGame: 'TABU',
    players: [
        { id: 'host', name: 'Anna' },
        { id: 'me', name: 'Ben' },
        { id: 'c', name: 'Cem' },
    ],
    gameState: { optedOut: { me: true, host: true } },
};
const user = { uid: 'me' };

function renderScreen(props = {}) {
    const handlers = { onResume: vi.fn(), onLeaveLobby: vi.fn() };
    render(<GamePausedScreen lobby={lobby} user={user} {...handlers} {...props} />);
    return handlers;
}

describe('GamePausedScreen', () => {
    test('nennt das laufende Spiel und markiert den eigenen Eintrag', () => {
        renderScreen();
        expect(screen.getByText(/Tabu läuft für die anderen weiter/)).toBeInTheDocument();
        expect(screen.getByText('(Du)')).toBeInTheDocument();
    });

    test('der Host zählt immer als im Spiel, auch wenn er pausiert hat', () => {
        renderScreen();
        expect(screen.getAllByText('im Spiel')).toHaveLength(2);
        expect(screen.getAllByText('in der Lobby')).toHaveLength(1);
        expect(screen.getByText('2 Spieler aktuell im Spiel')).toBeInTheDocument();
    });

    test('„Zurück ins Spiel" ruft onResume', async () => {
        const { onResume } = renderScreen();
        await userEvent.click(screen.getByRole('button', { name: /Zurück ins Spiel/ }));
        expect(onResume).toHaveBeenCalledOnce();
    });

    test('„Zum Hauptmenü" verlässt die Lobby nur nach Bestätigung', async () => {
        const confirm = vi.spyOn(window, 'confirm');
        const { onLeaveLobby } = renderScreen();
        const button = screen.getByRole('button', { name: /Zum Hauptmenü/ });

        confirm.mockReturnValueOnce(false);
        await userEvent.click(button);
        expect(onLeaveLobby).not.toHaveBeenCalled();

        confirm.mockReturnValueOnce(true);
        await userEvent.click(button);
        expect(onLeaveLobby).toHaveBeenCalledOnce();
        confirm.mockRestore();
    });
});
