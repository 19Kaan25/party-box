// Die Bildschirme mit festem Spielzustand: was zu sehen ist und was ein Tipp schreibt.
// Kein Netzwerk: updateDoc ist ein Fake.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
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

describe('Zeit um', () => {
    const live = (over = {}) => {
        const now = Date.now();
        return { ...playing, history: [], turn: { ...playing.turn, n: 4, stage: 'RUNNING', result: null, watchers: ['c', 'd'], startAt: now - 60_000, endsAt: now - 1000, ...over } };
    };
    const results = () => vi.mocked(updateDoc).mock.calls.map(([, p]) => (p as Record<string, { kind: string } | undefined>)['gameState.turn.result']?.kind).filter(Boolean);
    afterEach(() => { vi.useRealTimers(); });

    test('Darsteller und Aufpasser können noch „Ja“ oder „Nein“ tippen, Rater sehen weder Knöpfe noch Begriff', async () => {
        renderAs('c', live());
        await userEvent.click(screen.getByRole('button', { name: 'Ja, erraten' }));
        cleanup();
        renderAs('d', live());
        await userEvent.click(screen.getByRole('button', { name: 'Nein' }));
        expect(results()).toEqual(['erraten', 'zeit']);
        cleanup();
        renderAs('b', live());
        expect(screen.getByRole('heading', { name: 'Die Zeit ist um' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /erraten|Nein/ })).not.toBeInTheDocument();
    });
    test('ohne Antwort zählt es nach fünf Sekunden als Zeitablauf, vorher nicht', () => {
        vi.useFakeTimers();
        renderAs('a', live());
        act(() => { vi.advanceTimersByTime(3000); });
        expect(results()).toEqual([]);
        act(() => { vi.advanceTimersByTime(1500); });
        expect(results()).toEqual(['zeit']);
    });
});

describe('Regelverstoß', () => {
    const paused = (votes = {}, referee = 'HOST') => ({
        ...playing, history: [], cfg: { ...playing.cfg, referee },
        turn: { ...playing.turn, n: 4, stage: 'PAUSED', result: null, remainingMs: 20_000, watchers: ['c', 'd'], report: { by: 'c', reason: 'Ton/Sprechen', status: 'OPEN', votes } },
    });
    const patches = () => vi.mocked(updateDoc).mock.calls.map(([, p]) => p as Record<string, unknown>);

    test('das Team vom Darsteller und das meldende Team dürfen antworten, das dritte nicht', async () => {
        renderAs('d', paused());
        await userEvent.click(screen.getByRole('button', { name: /^Kein Verstoß/ }));
        expect(patches()).toEqual([{ 'gameState.turn.report.votes.blue': 'OK' }]);
        cleanup();
        renderAs('e', paused());
        expect(screen.queryByRole('button', { name: /Verstoß|Wiederholen/ })).not.toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Kurze Pause: Team Rot und Team Blau klären eine Meldung' })).toBeInTheDocument();
    });
    test('beide sagen Verstoß: kein Punkt', () => {
        renderAs('a', paused({ red: 'VIOLATION', blue: 'VIOLATION' }));
        expect(patches()).toContainEqual(expect.objectContaining({ 'gameState.turn.result': { n: 4, kind: 'regelverstoss', by: 'a' } }));
    });
    test('beide sagen kein Verstoß: weiter mit der Restzeit', () => {
        renderAs('a', paused({ red: 'OK', blue: 'OK' }));
        expect(patches()).toContainEqual(expect.objectContaining({ 'gameState.turn.stage': 'RUNNING', 'gameState.falseReports.c': 1 }));
    });
    test('nicht einig: der Durchgang wird wiederholt, auch bei Abstimmung für Korrekturen', () => {
        renderAs('a', paused({ red: 'OK', blue: 'VIOLATION' }, 'VOTE'));
        expect(patches()).toContainEqual(expect.objectContaining({ 'gameState.turn': expect.objectContaining({ n: 5, actor: 'a', repeat: true, stage: 'CHOOSE' }) }));
    });
    test('ohne Schiedsrichter entscheidet nur der Darsteller', async () => {
        renderAs('b', paused({}, 'OFF'));
        expect(screen.queryByRole('button', { name: /Stimmt/ })).not.toBeInTheDocument();
        cleanup();
        renderAs('a', paused({}, 'OFF'));
        await userEvent.click(screen.getByRole('button', { name: 'Stimmt' }));
        expect(patches()).toContainEqual(expect.objectContaining({ 'gameState.turn.result': { n: 4, kind: 'regelverstoss', by: 'a' } }));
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
