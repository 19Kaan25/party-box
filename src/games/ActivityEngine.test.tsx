// Die Bildschirme mit festem Spielzustand: was zu sehen ist und was ein Tipp schreibt.
// Kein Netzwerk: updateDoc ist ein Fake.
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { updateDoc } from '../lib/firestoreBridge';
import ActivityEngine from './ActivityEngine';

vi.mock('../lib/firestoreBridge', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../lib/firestoreBridge')>()),
    updateDoc: vi.fn(() => Promise.resolve()),
}));

const players = ['Anna', 'Ben', 'Cem', 'Dana', 'Emil', 'Fina'].map((name) => ({ id: name[0].toLowerCase(), name }));
const freshSetup = { categories: ['essen'], seconds: 60 };
const entry = { n: 3, team: 'red', actor: 'a', type: 'MIME', open: false, difficulty: 4, watchers: [], word: 'Zebra', kind: 'erraten', winner: null, before: { red: 2, blue: 5, green: 6 } };
const playing = {
    phase: 'PLAYING', setup: freshSetup, cfg: { categories: ['essen'], seconds: 60, referee: 'OFF', watcher: 'OPPONENTS' }, three: false,
    teams: { red: ['a', 'b'], blue: ['c', 'd'], green: ['e', 'f'] }, order: ['red', 'blue', 'green'], goal: 49, startType: 'EXPLAIN',
    positions: { red: 6, blue: 4, green: 5 }, skipsLeft: {}, falseReports: {}, history: [entry], appliedN: 3, actorCount: { red: 1 },
    turn: { n: 3, team: 'red', actor: 'a', type: 'MIME', open: false, stage: 'REVEAL', difficulty: 4, card: 0, watchers: [], guesser: null, result: { n: 3, kind: 'erraten' }, reporters: {} },
};

function renderAs(uid: string, gameState: Record<string, unknown>) {
    render(<ActivityEngine lobby={{ id: 'K4ZP', players, gameState, settings: {} }} user={{ uid }} isHost={uid === 'a'} db={{}} updateLobbyStatus={vi.fn()} onlineIds={new Set()} />);
}

beforeEach(() => {
    vi.mocked(updateDoc).mockClear();
    localStorage.clear();
    window.scrollTo = vi.fn();
    window.confirm = () => true;
});

test('Kurzanleitung kommt vor dem Spiel von selbst, mitten im Spiel nie', () => {
    renderAs('b', { phase: 'SETUP', setup: freshSetup });
    expect(screen.getByRole('dialog', { name: 'So geht Activity' })).toBeInTheDocument();
    cleanup();
    renderAs('b', playing);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

describe('Während der Partie', () => {
    test('ein Tipp auf ein Team zeigt, wer in welchem Team ist', async () => {
        renderAs('d', playing);
        await userEvent.click(screen.getByRole('button', { name: /^Team Grün, Feld 5/ }));
        const dialog = within(screen.getByRole('dialog', { name: 'Wer ist in welchem Team?' }));
        expect(dialog.getByText(/^Dana/)).toHaveTextContent('Dana (du)');
        for (const name of ['Emil', 'Fina', 'Cem']) expect(dialog.getByText(name)).toBeInTheDocument();
    });

    test('die Auflösung erklärt die Kette in der richtigen Reihenfolge', () => {
        renderAs('d', playing);
        expect(screen.getAllByText(/Stufe 4|und schiebt/).map((el) => el.textContent)).toEqual([
            'Begriff erraten, Stufe 4',
            'Team Rot landet auf Feld 6 und schiebt Team Grün zurück auf Feld 5.',
            'Team Grün rutscht auf Feld 5 und schiebt Team Blau zurück auf Feld 4.',
        ]);
    });

    test('der Host lässt den letzten Durchgang wiederholen: gleiche Person und Art, Figuren zurück', async () => {
        renderAs('a', playing);
        await userEvent.click(screen.getByRole('button', { name: 'Schiedsrichter' }));
        await userEvent.click(screen.getByRole('button', { name: /Letzten Durchgang wiederholen/ }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
            'gameState.phase': 'PLAYING',
            'gameState.positions': { red: 2, blue: 5, green: 6 },
            'gameState.turn': expect.objectContaining({ n: 4, actor: 'a', type: 'MIME', stage: 'CHOOSE', card: null, repeat: true }),
        }));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    test('Stufen heißen nur Leicht, Mittel, Schwer', () => {
        renderAs('a', { ...playing, turn: { ...playing.turn, n: 4, stage: 'CHOOSE', card: null, result: null } });
        expect(['Leicht', 'Mittel', 'Schwer'].map((name) => screen.getByRole('button', { name: new RegExp(name) }).textContent))
            .toEqual(['3Leicht3 Felder', '4Mittel4 Felder', '5Schwer5 Felder']);
    });
});

describe('Vor der Partie', () => {
    const written = (key: string) => vi.mocked(updateDoc).mock.calls
        .map(([, patch]) => (patch as Record<string, unknown>)[`gameState.setup.${key}`]).filter((v) => v !== undefined);
    beforeEach(() => localStorage.setItem('activity-intro-v1', '1'));

    test('30 Sekunden zum Antippen und eine eigene Zeit, zu kleine Werte werden angehoben', async () => {
        renderAs('a', { phase: 'SETUP', setup: freshSetup });
        await userEvent.click(screen.getByRole('button', { name: '30 s' }));
        const field = screen.getByRole('textbox', { name: /Eigene Zeit/ });
        await userEvent.type(field, '75');
        await userEvent.tab();
        await userEvent.type(field, '5');
        await userEvent.tab();
        expect(written('seconds')).toEqual([30, 75, 75, 10]);
    });

    test('Teams von Hand: Team wählen, Name antippen, Rest auf einmal', async () => {
        renderAs('a', { phase: 'SETUP', setup: { ...freshSetup, teams: { red: ['a', 'b', 'c'], blue: [] } } });
        await userEvent.click(screen.getByRole('button', { name: /^Team Blau auswählen/ }));
        await userEvent.click(screen.getByRole('button', { name: 'Cem' }));
        await userEvent.click(screen.getByRole('button', { name: 'Alle übrigen in Team Blau' }));
        expect(written('teams')).toEqual([{ red: ['a', 'b'], blue: ['c'] }, { red: ['a', 'b', 'c'], blue: ['d', 'e', 'f'] }]);
    });

    test('beim Start wird eine Art für das Startfeld ausgelost, und der erste Zug nimmt sie', async () => {
        renderAs('a', { phase: 'SETUP', setup: { ...freshSetup, teams: { red: ['a', 'b', 'c'], blue: ['d', 'e', 'f'] } } });
        await userEvent.click(screen.getByRole('button', { name: 'Spiel starten' }));
        const { gameState } = vi.mocked(updateDoc).mock.calls.at(-1)![1] as unknown as { gameState: { startType: string; turn: { type: string } } };
        expect(['DRAW', 'MIME', 'EXPLAIN']).toContain(gameState.startType);
        expect(gameState.turn.type).toBe(gameState.startType);
    });
});
