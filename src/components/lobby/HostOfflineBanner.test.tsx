import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import HostOfflineBanner from './HostOfflineBanner';
import type { LobbyPlayer, LobbyView } from '../../lib/legacyPatch';

const player = (id: string, name: string): LobbyPlayer => ({ id, name, isHost: false, globalScore: 0, photoURL: null, username: null, discriminator: null });
const lobbyOf = (hostId: string): LobbyView => ({
    id: 'K4ZP', hostId, status: 'LOBBY_WAITING', currentGame: null, settings: {},
    players: [player('host', 'Anna'), player('me', 'Ben'), player('c', 'Cem')],
    usedImposterWords: [], customImposterWords: [], gameState: {},
});

const onClaim = vi.fn();
const banner = (online: string[], hostId = 'host', userId = 'me') =>
    <HostOfflineBanner lobby={lobbyOf(hostId)} userId={userId} onlineIds={new Set(online)} onClaim={onClaim} />;
const button = () => screen.queryByRole('button', { name: 'Partyleitung übernehmen' });
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

beforeEach(() => { vi.useFakeTimers(); onClaim.mockClear(); });
afterEach(() => { vi.useRealTimers(); });

describe('HostOfflineBanner', () => {
    test('erscheint erst, wenn der Host 30 s offline ist, und übernimmt auf Tipp', () => {
        render(banner(['me', 'c']));
        wait(29_000);
        expect(button()).not.toBeInTheDocument();
        wait(1_000);
        expect(screen.getByText('Anna ist nicht verbunden')).toBeInTheDocument();
        fireEvent.click(button()!);
        expect(onClaim).toHaveBeenCalledOnce();
    });

    test('kurz weg zählt nicht: Kommt der Host zurück, beginnt die Wartezeit neu', () => {
        const { rerender } = render(banner(['me']));
        wait(20_000);
        rerender(banner(['me', 'host']));
        rerender(banner(['me']));
        wait(20_000);
        expect(button()).not.toBeInTheDocument();
        wait(10_000);
        expect(button()).toBeInTheDocument();
    });

    test('verschwindet, sobald der Host zurück ist, und wartet danach wieder', () => {
        const { rerender } = render(banner(['me']));
        wait(30_000);
        rerender(banner(['me', 'host']));
        expect(button()).not.toBeInTheDocument();
        rerender(banner(['me']));
        expect(button()).not.toBeInTheDocument();
    });

    test('andere Spieler gehen und kommen: die Wartezeit läuft weiter', () => {
        const { rerender } = render(banner(['me', 'c']));
        wait(20_000);
        rerender(banner(['me']));
        wait(10_000);
        expect(button()).toBeInTheDocument();
    });

    test('ist der neue Host auch weg, beginnt die Wartezeit neu', () => {
        const { rerender } = render(banner(['me']));
        wait(30_000);
        rerender(banner(['me'], 'c'));
        expect(button()).not.toBeInTheDocument();
        wait(30_000);
        expect(screen.getByText('Cem ist nicht verbunden')).toBeInTheDocument();
    });

    test('nie beim Host selbst, ohne Lobby oder wenn das eigene Handy nicht verbunden ist', () => {
        const { rerender } = render(banner(['c'], 'me'));
        wait(60_000);
        expect(button()).not.toBeInTheDocument();
        rerender(banner([]));
        wait(60_000);
        expect(button()).not.toBeInTheDocument();
        rerender(<HostOfflineBanner lobby={null} userId="me" onlineIds={new Set(['me'])} onClaim={onClaim} />);
        wait(60_000);
        expect(button()).not.toBeInTheDocument();
    });
});
