// Testhilfe für die Einstellungsbildschirme: rendert eine Engine in der Phase SETUP und wendet geschriebene
// Einstellungen wie in der echten Lobby sofort an. Der Start selbst wird nur aufgezeichnet, nicht ausgeführt.
// Wie ein Bedienelement gefunden wird, steht nur hier: Ändert ein Umbau das, reicht eine Anpassung an dieser Stelle.
// Die Testdatei muss `../lib/firestoreBridge` mocken (updateDoc = vi.fn()).
import type { ComponentType } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, vi } from 'vitest';
import { updateDoc } from '../lib/firestoreBridge';
import { applyLegacyPatch, isSyncedMoment, type GameState, type LobbyView } from '../lib/legacyPatch';

const NAMES = ['Anna', 'Ben', 'Cem', 'Dana', 'Emil', 'Fina', 'Gina', 'Hugo'];
/** Anna = a, Ben = b, …; Anna ist Host. */
const lobbyPlayers = (count: number) => NAMES.slice(0, count).map((name) => ({
    id: name[0].toLowerCase(), name, isHost: name === 'Anna', globalScore: 0, photoURL: null, username: null, discriminator: null,
}));

interface EngineProps {
    lobby: LobbyView;
    user: { uid: string };
    isHost: boolean;
    db: unknown;
    updateLobbyStatus: () => Promise<void>;
    leaveLobby: () => void;
    onlineIds: Set<string>;
}
interface Options {
    players: number;
    setup?: Record<string, unknown>;
    /** Weitere Felder des gameState, z. B. Reste der letzten Partie. */
    state?: GameState;
    /** Wer davor sitzt, Standard ist der Host. */
    as?: string;
}

type Name = string | RegExp;
// hidden: auch in einem zugeklappten Bereich.
export const button = (name: Name) => screen.getByRole('button', { name, hidden: true });
export const buttons = (name: Name) => screen.queryAllByRole('button', { name, hidden: true });
/** Textfeld nach Namen; manche haben heute keinen, dann nach dem Platzhalter. */
export const field = (name: Name) => screen.queryByRole('textbox', { name, hidden: true }) ?? screen.getByPlaceholderText(name);
export async function tap(...names: Name[]) {
    for (const name of names) await userEvent.click(button(name));
}
/** Feld leeren und neu ausfüllen, ohne es zu verlassen. */
export async function fill(element: HTMLElement, text: string) {
    await userEvent.clear(element);
    if (text) await userEvent.type(element, text);
}

export function renderSetup(Engine: ComponentType<EngineProps>, { players, setup, state, as = 'a' }: Options) {
    let lobby: LobbyView = {
        id: 'K4ZP', hostId: 'a', status: 'GAME_IN_PROGRESS', currentGame: null, settings: {}, usedImposterWords: [], customImposterWords: [],
        players: lobbyPlayers(players), gameState: { phase: 'SETUP', ...state, ...(setup && { setup }) },
    };
    let started: GameState | null = null;
    const element = () => (
        <Engine lobby={lobby} user={{ uid: as }} isHost={as === 'a'} db={{}} updateLobbyStatus={async () => {}} leaveLobby={() => {}} onlineIds={new Set()} />
    );
    const alert = vi.spyOn(window, 'alert').mockReset().mockImplementation(() => {});
    vi.mocked(updateDoc).mockReset().mockImplementation(async (_ref, patch) => {
        const next = applyLegacyPatch(lobby, patch);
        if (isSyncedMoment(patch)) {
            started = next.gameState;
            return;
        }
        lobby = next;
        view.rerender(element());
    });
    const view = render(element());

    const start = async () => {
        await userEvent.click(button(/^Spiel starten/));
        return started as (GameState & Record<string, never>) | null;
    };
    return {
        /** Die gespeicherten Einstellungen (Rohwerte). */
        saved: () => (lobby.gameState.setup ?? {}) as Record<string, unknown>,
        /** Jemand kommt dazu oder geht. */
        setPlayers: (count: number) => { lobby = { ...lobby, players: lobbyPlayers(count) }; view.rerender(element()); },
        /** Tippt auf „Spiel starten“ und liefert den gameState der neuen Partie, null = nicht gestartet. */
        start,
        /** Start geht nicht: Knopf gesperrt oder Meldung, und der Grund steht irgendwo auf dem Bildschirm. */
        expectBlocked: async (reason: RegExp) => {
            expect(await start()).toBeNull();
            if (!alert.mock.calls.length) expect(button(/^Spiel starten/)).toBeDisabled();
            expect(`${document.body.textContent} ${alert.mock.calls.join(' ')}`).toMatch(reason);
        },
        /** Mitspieler: jeden Knopf antippen, in jedes Feld tippen, nichts davon darf etwas schreiben. */
        expectReadOnly: async () => {
            for (const b of screen.getAllByRole('button', { hidden: true })) await userEvent.click(b);
            for (const role of ['textbox', 'spinbutton']) {
                for (const f of screen.queryAllByRole(role, { hidden: true })) {
                    await userEvent.type(f, '7{Enter}');
                    await userEvent.tab();
                }
            }
            expect(updateDoc).not.toHaveBeenCalled();
        },
    };
}
