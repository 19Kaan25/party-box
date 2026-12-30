import { afterEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import GameHeader from './GameHeader';

function renderHeader(props = {}) {
    const handlers = { onReturnToLobby: vi.fn(), onRestart: vi.fn(), leaveLobby: vi.fn(), updateLobbyStatus: vi.fn() };
    render(<GameHeader global isHost {...handlers} {...props} />);
    return handlers;
}
const openMenu = () => userEvent.click(screen.getByRole('button', { name: 'Spielmenü' }));
const scrollTo = (y: number) => act(() => {
    Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
    window.dispatchEvent(new Event('scroll'));
});

afterEach(() => { vi.restoreAllMocks(); scrollTo(0); });

describe('GameHeader im laufenden Spiel', () => {
    test('bietet dem Host die Spieleinstellungen an, aber keinen Zurück-Knopf', async () => {
        renderHeader();
        expect(screen.queryByRole('button', { name: 'Zur Lobby' })).not.toBeInTheDocument();
        await openMenu();
        expect(screen.getByRole('button', { name: /Zu den Spieleinstellungen/ })).toBeInTheDocument();
    });

    test('fragt vor der Rückkehr zur Lobby nach', async () => {
        const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
        const { onReturnToLobby } = renderHeader();
        await openMenu();
        await userEvent.click(screen.getByRole('button', { name: /Zurück zur Lobby/ }));
        expect(confirm).toHaveBeenCalled();
        expect(onReturnToLobby).not.toHaveBeenCalled();
    });
});

describe('GameHeader in den Spieleinstellungen', () => {
    test('Host kommt mit einem Tipp ohne Nachfrage zur Lobby', async () => {
        const confirm = vi.spyOn(window, 'confirm');
        const { onReturnToLobby } = renderHeader({ inSetup: true });
        await userEvent.click(screen.getByRole('button', { name: 'Zur Lobby' }));
        expect(confirm).not.toHaveBeenCalled();
        expect(onReturnToLobby).toHaveBeenCalledOnce();
    });

    test('das Menü bietet die Spieleinstellungen nicht noch einmal an', async () => {
        renderHeader({ inSetup: true });
        await openMenu();
        expect(screen.queryByRole('button', { name: /Zu den Spieleinstellungen/ })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Zum Hauptmenü/ })).toBeInTheDocument();
    });

    test('Gäste werden gefragt, weil das Spiel ohne sie weiterläuft', async () => {
        const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
        const { onReturnToLobby } = renderHeader({ inSetup: true, isHost: false });
        await userEvent.click(screen.getByRole('button', { name: 'Zur Lobby' }));
        expect(confirm).toHaveBeenCalledOnce();
        expect(onReturnToLobby).toHaveBeenCalledOnce();
    });

    test('ein eigener Zurück-Schritt geht vor (Codenames: Spielfeld → Teams)', async () => {
        const run = vi.fn();
        const { onReturnToLobby } = renderHeader({ inSetup: true, previousStep: { label: 'Teams', run } });
        await userEvent.click(screen.getByRole('button', { name: 'Zurück: Teams' }));
        expect(run).toHaveBeenCalledOnce();
        expect(onReturnToLobby).not.toHaveBeenCalled();
    });
});

describe('Spielmenü-Knopf', () => {
    test('zeigt nach dem Runterscrollen nur das Symbol, ganz oben wieder den Text', () => {
        renderHeader();
        const button = screen.getByRole('button', { name: 'Spielmenü' });
        expect(button).toHaveAttribute('data-compact', 'false');
        scrollTo(200);
        expect(button).toHaveAttribute('data-compact', 'true');
        expect(screen.getByRole('button', { name: 'Spielmenü' })).toBe(button);
        scrollTo(0);
        expect(button).toHaveAttribute('data-compact', 'false');
    });

    test('schließt mit Escape und bei Tipp daneben', async () => {
        renderHeader();
        await openMenu();
        await userEvent.keyboard('{Escape}');
        expect(screen.queryByRole('button', { name: /Zum Hauptmenü/ })).not.toBeInTheDocument();
        await openMenu();
        await userEvent.click(document.body);
        expect(screen.queryByRole('button', { name: /Zum Hauptmenü/ })).not.toBeInTheDocument();
    });
});
