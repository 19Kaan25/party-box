// Halter für die Einstellungs-Tests der Spiele: wendet jeden Patch wie der Server an und rendert neu.
// Die Testdatei selbst ersetzt updateDoc per vi.mock durch vi.fn().
import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { act, render, screen, within } from '@testing-library/react';
import { vi } from 'vitest';
import { updateDoc } from '../lib/firestoreBridge';
import { applyLegacyPatch, type GameState, type LegacyPatch, type LobbyView } from '../lib/legacyPatch';

interface EngineProps {
    lobby: LobbyView; user: { uid: string }; isHost: boolean; db: object;
    updateLobbyStatus: (status: string | null, game?: string | null, data?: LegacyPatch) => Promise<void>;
    leaveLobby: () => void;
}

/** Namen werden zu Spielern, die id ist der kleine Anfangsbuchstabe. Der erste ist Host. */
export const toPlayers = (names: string[]) => names.map((name, i) => ({
    id: name[0].toLowerCase(), name, isHost: i === 0, globalScore: 0, photoURL: null, username: null, discriminator: null,
}));

export function renderEngine(
    Engine: (props: EngineProps) => ReactNode,
    { names, gameState, uid, lobby: extra }: { names: string[]; gameState: GameState; uid?: string; lobby?: Partial<LobbyView> },
) {
    const players = toPlayers(names);
    const hostId = players[0].id;
    const patches: LegacyPatch[] = [];
    let current: LobbyView = {
        id: 'K4ZP', hostId, status: 'GAME_IN_PROGRESS', currentGame: 'TEST', settings: {}, players,
        usedImposterWords: [], customImposterWords: [], gameState, ...extra,
    };
    let show = () => {};
    const write = async (patch: LegacyPatch) => {
        patches.push(patch);
        current = applyLegacyPatch(current, patch);
        show();
    };
    vi.mocked(updateDoc).mockImplementation((_ref, patch) => write(patch));

    const subscribe = (listener: () => void) => { show = listener; return () => { show = () => {}; }; };
    function Holder() {
        const lobby = useSyncExternalStore(subscribe, () => current);
        // Eingeklapptes steht offen: Ob eine Einstellung unter „Weitere Regeln“ liegt, ist den Regeltests egal.
        useEffect(() => { document.querySelectorAll('details').forEach((el) => { el.open = true; }); });
        return (
            <Engine
                lobby={lobby} user={{ uid: uid ?? hostId }} isHost={(uid ?? hostId) === hostId} db={{}} leaveLobby={vi.fn()}
                updateLobbyStatus={(status, game, data) => write({ ...(status && { status }), ...(game && { currentGame: game }), ...data })}
            />
        );
    }
    render(<Holder />);

    return {
        /** Alle geschriebenen Patches in Reihenfolge. */
        patches,
        last: () => patches.at(-1),
        lobby: () => current,
        /** Patch von einem anderen Gerät. */
        receive: (patch: LegacyPatch) => act(() => { write(patch); }),
        /** Jemand kommt dazu oder geht. */
        setPlayers: (next: string[]) => act(() => {
            current = { ...current, players: toPlayers(next) };
            show();
        }),
    };
}

/**
 * Der nächste Knopf zu einem Text, egal wie tief er in der Zeile liegt. Für Knöpfe, deren Name nicht sagt, zu wem
 * sie gehören. Steht der Text mehrmals da, gewinnt die Stelle mit dem kürzesten Weg.
 */
export function buttonNear(text: string, name?: string): HTMLElement {
    let level: HTMLElement[] = screen.getAllByText(text);
    while (level.length > 0) {
        const found = level.flatMap((el) => within(el).queryAllByRole('button', { name }));
        if (found.length > 0) return found[0];
        level = level.flatMap((el) => el.parentElement ?? []);
    }
    throw new Error(`Kein Knopf bei „${text}“`);
}
