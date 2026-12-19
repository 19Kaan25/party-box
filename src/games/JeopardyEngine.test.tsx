// Die Bildschirme mit festem Spielzustand: was Moderator und Spieler sehen und was ein Tipp schreibt.
// Kein Netzwerk: updateDoc ist ein Fake, der Fragenkatalog ein Test-Katalog.
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { updateDoc } from '../lib/firestoreBridge';
import type { LobbyView } from '../lib/legacyPatch';
import JeopardyEngine from './JeopardyEngine';

vi.mock('../lib/firestoreBridge', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../lib/firestoreBridge')>()),
    updateDoc: vi.fn(),
}));
vi.mock('./jeopardyCatalog', () => ({
    CATEGORIES: ['a', 'b', 'c', 'd', 'e'].map((id) => ({
        id,
        name: `Kategorie ${id.toUpperCase()}`,
        questions: [100, 200, 300, 400, 500].map((points) => ({
            id: `${id}${points}`, points, question: `Frage ${id}${points}`, answer: `Antwort ${id}${points}`,
        })),
    })),
}));

const FAR = Date.now() + 60_000;
const players = ['mod', 'r1', 'b1', 'g1'].map((id) => ({
    id, name: id.toUpperCase(), isHost: id === 'mod', globalScore: 0, photoURL: null, username: null, discriminator: null,
}));

function lobbyWith(clue: Record<string, unknown> | null, buzz: Record<string, string[]> = {}): LobbyView {
    return {
        id: 'K4ZP', hostId: 'mod', status: 'GAME_IN_PROGRESS', currentGame: 'JEOPARDY', settings: {},
        usedImposterWords: [], customImposterWords: [], players,
        gameState: {
            phase: 'PLAYING',
            cfg: { mode: 'TURNS', seconds: 30, dailyDouble: false, negative: true, moderatorId: 'mod', solo: false },
            members: { red: ['r1'], blue: ['b1'], green: ['g1'] },
            order: ['red', 'blue', 'green'],
            scores: { red: 0, blue: 100, green: 0 },
            board: { cats: ['a', 'b', 'c', 'd', 'e'], ids: ['a', 'b', 'c', 'd', 'e'].map((id) => [100, 200, 300, 400, 500].map((p) => `${id}${p}`)), dd: null },
            used: {},
            picker: 'red',
            n: 1,
            clue,
            buzz,
        },
    };
}
const answerClue = { n: 1, cell: '1-4', stage: 'ANSWER', team: 'red', openAt: 0, endsAt: FAR, tried: [], peek: [], log: [] };

function renderAs(uid: string, lobby: LobbyView) {
    render(<JeopardyEngine lobby={lobby} user={{ uid }} isHost={uid === 'mod'} db={{}} updateLobbyStatus={vi.fn()} />);
}

beforeEach(() => vi.mocked(updateDoc).mockClear());

describe('Moderator', () => {
    test('sieht Frage und Lösung und wertet richtig: +500 für das Team am Zug', async () => {
        renderAs('mod', lobbyWith(answerClue));
        expect(screen.getByText('Frage b500')).toBeInTheDocument();
        expect(screen.getByText('Antwort b500')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: /Richtig/ }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
            'gameState.phase': 'PLAYING',
            'gameState.scores.red': 500,
            'gameState.clue.stage': 'REVEAL',
            'gameState.clue.winner': 'red',
        }));
    });

    test('falsch: −250 und das andere Team darf abstauben', async () => {
        renderAs('mod', lobbyWith(answerClue));
        await userEvent.click(screen.getByRole('button', { name: /Falsch/ }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
            'gameState.scores.red': -250,
            'gameState.clue.stage': 'OPEN',
            'gameState.clue.tried': ['red'],
        }));
    });

    test('Abstauben falsch, Fenster noch offen: das nächste Team in der Reihenfolge ist dran, das Fenster läuft weiter', async () => {
        const open = { ...answerClue, stage: 'OPEN', tried: ['red'] };
        renderAs('mod', lobbyWith(open, { 1: ['b1', 'g1'] }));
        expect(screen.getByText(/B1 \(Team Blau\) hat gebuzzert/)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: /Falsch/ }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
            'gameState.scores.blue': -150,
            'gameState.clue.stage': 'OPEN',
            'gameState.clue.tried': ['red', 'blue'],
            'gameState.clue.endsAt': FAR,
        }));
    });

    test('Abstauben falsch, Fenster zu und niemand mehr in der Reihenfolge: Lösung', async () => {
        const open = { ...answerClue, stage: 'OPEN', tried: ['red'], endsAt: Date.now() - 1000 };
        renderAs('mod', lobbyWith(open, { 1: ['b1'] }));
        await userEvent.click(screen.getByRole('button', { name: /Falsch/ }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
            'gameState.clue.stage': 'REVEAL',
            'gameState.clue.winner': null,
        }));
    });

    test('ändert Punkte von Hand', async () => {
        renderAs('mod', lobbyWith(null));
        await userEvent.click(screen.getByRole('button', { name: 'Team Blau: 100 Punkte dazu' }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), { 'gameState.scores.blue': 200 });
    });
});

describe('Spieler', () => {
    test('sieht, welches Team er ist und welches dran ist', () => {
        renderAs('b1', lobbyWith(answerClue));
        expect(screen.getByText('Du bist Team Blau')).toBeInTheDocument();
        expect(screen.getByText('Team Rot antwortet')).toBeInTheDocument();
    });

    test('Antippen eines Teams im Spielstand zeigt seine Mitglieder', async () => {
        renderAs('mod', lobbyWith(null));
        expect(screen.queryByText('G1')).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Team Grün: Mitglieder zeigen' }));
        expect(screen.getByRole('region', { name: 'Mitglieder Team Grün' })).toHaveTextContent('G1');
        await userEvent.click(screen.getByRole('button', { name: 'Team Grün: Mitglieder zeigen' }));
        expect(screen.queryByRole('region', { name: 'Mitglieder Team Grün' })).not.toBeInTheDocument();
    });

    test('sieht die Buzz-Reihenfolge', () => {
        renderAs('r1', lobbyWith({ ...answerClue, stage: 'OPEN', tried: ['red'] }, { 1: ['g1', 'b1'] }));
        const queue = screen.getByRole('list', { name: 'Buzz-Reihenfolge' });
        expect(queue).toHaveTextContent(/1.*G1.*2.*B1/);
    });

    test('sieht die Frage, aber nicht die Lösung, und kann nicht werten', () => {
        renderAs('b1', lobbyWith(answerClue));
        expect(screen.getByText('Frage b500')).toBeInTheDocument();
        expect(screen.queryByText('Antwort b500')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Richtig/ })).not.toBeInTheDocument();
    });

    test('Abstauben: das andere Team buzzert, das Team am Zug nicht', async () => {
        const open = { ...answerClue, stage: 'OPEN', tried: ['red'] };
        renderAs('r1', lobbyWith(open));
        expect(screen.queryByRole('button', { name: 'BUZZ' })).not.toBeInTheDocument();
    });

    test('Buzz schreibt nur die eigene ID in buzz.{n}', async () => {
        renderAs('b1', lobbyWith({ ...answerClue, stage: 'OPEN', tried: ['red'] }));
        await userEvent.click(screen.getByRole('button', { name: 'BUZZ' }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), {
            'gameState.phase': 'PLAYING',
            'gameState.buzz.1': { __op: 'arrayUnion', values: ['b1'] },
        });
    });

    test('Team am Zug wählt ein Feld, das andere nicht', async () => {
        renderAs('b1', lobbyWith(null));
        expect(screen.getByRole('button', { name: 'Kategorie A für 100' })).toBeDisabled();
    });
});
