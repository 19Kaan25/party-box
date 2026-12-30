// Die Bildschirme mit festem Spielzustand: was zu sehen ist und was ein Tipp schreibt.
// Kein Netzwerk: updateDoc ist ein Fake.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { updateDoc } from '../lib/firestoreBridge';
import ActivityEngine from './ActivityEngine';
import { TimerBar } from './ActivityStatus';

vi.mock('../lib/firestoreBridge', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../lib/firestoreBridge')>()),
    updateDoc: vi.fn(() => Promise.resolve()),
}));

const players = ['Anna', 'Ben', 'Cem', 'Dana', 'Emil', 'Fina'].map((name) => ({ id: name[0].toLowerCase(), name }));
const freshSetup = { categories: ['essen'], seconds: 60 };
const entry = { n: 3, team: 'red', actor: 'a', type: 'EXPLAIN', open: false, difficulty: 4, watchers: [], word: 'Zebra', kind: 'erraten', winner: null, before: { red: 2, blue: 5, green: 6 } };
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
            'gameState.turn': expect.objectContaining({ n: 4, actor: 'a', type: 'EXPLAIN', stage: 'CHOOSE', card: null, repeat: true }),
        }));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    test('nicht erraten: es steht da, wer wo stehen bleibt, und wer als Nächstes womit dran ist', () => {
        renderAs('d', { ...playing, positions: entry.before, history: [{ ...entry, kind: 'zeit' }] });
        expect(screen.getByText(/^Begriff wurde nicht erraten\./)).toHaveTextContent('Begriff wurde nicht erraten. Team Rot bleibt auf Feld 2.');
        expect(screen.getByText(/^Als Nächstes:/)).toHaveTextContent('Als Nächstes: Cem mit Erklären');
        expect(screen.getByText('Cem')).toHaveClass('text-blue-400');
    });

    test('das eigene Team ist im Teamstand markiert, Zuschauer sehen keine Markierung', () => {
        const two = { ...playing, teams: { red: ['a', 'b'], blue: ['c', 'd'] }, order: ['red', 'blue'], positions: { red: 6, blue: 4 } };
        renderAs('d', two);
        expect(screen.getByRole('button', { name: /^Team Blau, Feld 4/ })).toHaveTextContent(/Blau *\(dein Team\)/);
        expect(screen.getAllByText('(dein Team)')).toHaveLength(1);
        cleanup();
        renderAs('e', two);
        expect(screen.queryByText('(dein Team)')).not.toBeInTheDocument();
    });

    test('Stufen heißen nur Leicht, Mittel, Schwer', () => {
        renderAs('a', { ...playing, turn: { ...playing.turn, n: 4, stage: 'CHOOSE', card: null, result: null } });
        expect(['Leicht', 'Mittel', 'Schwer'].map((name) => screen.getByRole('button', { name: new RegExp(name) }).textContent))
            .toEqual(['3Leicht3 Felder', '4Mittel4 Felder', '5Schwer5 Felder']);
    });
});

describe('Schiedsrichter-Menü', () => {
    const open = async (gameState: Record<string, unknown>, referee = 'VOTE') => {
        renderAs('a', { ...playing, cfg: { ...playing.cfg, referee }, ...gameState });
        await userEvent.click(screen.getByRole('button', { name: 'Schiedsrichter' }));
    };
    const patches = () => vi.mocked(updateDoc).mock.calls.map(([, p]) => p as Record<string, unknown>);
    const adjust = async () => {
        await userEvent.click(screen.getByText('Felder und Überspringen anpassen'));
        const plus = screen.getByRole('button', { name: 'Team Rot ein Feld vor' });
        await userEvent.click(plus);
        await userEvent.click(plus);
        await userEvent.click(plus);
        await userEvent.click(screen.getByRole('button', { name: 'Team Blau ein Feld zurück' }));
        expect(patches()).toEqual([]);
        await userEvent.click(screen.getByRole('button', { name: /^(Speichern|Zur Abstimmung stellen)/ }));
    };

    test('Felder: erst alles einstellen, dann eine einzige Abstimmung', async () => {
        await open({});
        await adjust();
        expect(patches()).toEqual([{ 'gameState.proposal': expect.objectContaining({
            kind: 'adjust', payload: { pos: { red: 3, blue: -1 }, skips: {} }, label: 'Team Rot 3 Felder vor, Team Blau 1 Feld zurück',
        }) }]);
    });
    test('Felder: korrigiert der Host allein, wird alles auf einmal gespeichert', async () => {
        await open({}, 'HOST');
        await adjust();
        expect(patches()).toEqual([expect.objectContaining({ 'gameState.positions': { red: 9, blue: 3, green: 5 } })]);
    });
    test('angenommene Abstimmung: der Host setzt alle Felder', () => {
        const votes = { a: true, b: true, c: true, d: true };
        renderAs('a', { ...playing, proposal: { id: 'x', kind: 'adjust', payload: { pos: { red: 3 }, skips: {} }, label: '', by: 'a', votes } });
        expect(patches()).toContainEqual(expect.objectContaining({ 'gameState.positions': { red: 9, blue: 4, green: 5 } }));
    });

    // Blau ist schon dran (Feld 4 = Pantomime), hat aber noch nicht angefangen.
    const blueNext = { turn: { ...playing.turn, n: 4, team: 'blue', actor: 'c', type: 'MIME', stage: 'CHOOSE', card: null, difficulty: null, result: null } };
    const moveBlue = async () => {
        await userEvent.click(screen.getByText('Felder und Überspringen anpassen'));
        await userEvent.click(screen.getByRole('button', { name: 'Team Blau ein Feld vor' }));
        await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    };
    test('versetzt der Host das Team, das dran ist, gilt sofort die Aufgabe des neuen Felds', async () => {
        await open(blueNext, 'HOST');
        await moveBlue();
        expect(patches()).toEqual([expect.objectContaining({ 'gameState.turn': expect.objectContaining({ n: 4, actor: 'c', type: 'EXPLAIN', stage: 'CHOOSE', moved: true }) })]);
    });
    test('auch wenn schon eine Stufe gewählt ist: dann wird neu gewählt', async () => {
        await open({ turn: { ...blueNext.turn, stage: 'READY', difficulty: 3, card: 2 } }, 'HOST');
        await moveBlue();
        expect(patches()).toEqual([expect.objectContaining({ 'gameState.turn': expect.objectContaining({ type: 'EXPLAIN', stage: 'CHOOSE', card: null, difficulty: null }) })]);
    });
    test('läuft der Durchgang schon, bleibt die Aufgabe', async () => {
        const now = Date.now();
        await open({ turn: { ...blueNext.turn, stage: 'RUNNING', difficulty: 3, card: 2, startAt: now - 1000, endsAt: now + 50_000 } }, 'HOST');
        await moveBlue();
        expect(patches()[0]).not.toHaveProperty('gameState.turn');
    });
    test('Ergebnis ändern: Korrekturen an den Feldern bleiben, und der nächste Zug passt zum Feld', async () => {
        // Nach dem Zug (rot 6, blau 4, grün 5) hat der Host Grün um 3 vorgesetzt.
        await open({ ...blueNext, positions: { red: 6, blue: 4, green: 8 } }, 'HOST');
        await userEvent.click(screen.getByRole('button', { name: 'Nicht erraten' }));
        expect(patches()).toEqual([expect.objectContaining({
            'gameState.positions': { red: 2, blue: 5, green: 9 }, 'gameState.turn': expect.objectContaining({ type: 'EXPLAIN' }),
        })]);
    });

    const title = 'Ergebnis der Erklärung von „Zebra“ (Anna) ändern';
    test('Ergebnis ändern: Begriff und Name stehen da, das aktuelle Ergebnis ist markiert, geändert wird erst nach Rückfrage', async () => {
        const confirm = vi.fn(() => false);
        window.confirm = confirm;
        await open({}, 'HOST');
        expect(screen.getByText(title)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /^Erraten/, pressed: true })).toBeDisabled();
        const miss = screen.getByRole('button', { name: 'Nicht erraten', pressed: false });
        await userEvent.click(miss);
        expect(confirm).toHaveBeenCalledOnce();
        expect(patches()).toEqual([]);
        confirm.mockReturnValue(true);
        await userEvent.click(miss);
        expect(patches()).toEqual([expect.objectContaining({ 'gameState.positions': { red: 2, blue: 5, green: 6 } })]);
    });
    test('Zeitablauf gilt als „Nicht erraten“', async () => {
        await open({ history: [{ ...entry, kind: 'zeit' }] });
        expect(screen.getByRole('button', { name: /^Nicht erraten/, pressed: true })).toBeDisabled();
    });
    test('während eines Durchgangs lässt sich kein altes Ergebnis ändern', async () => {
        const now = Date.now();
        await open({ turn: { ...playing.turn, n: 4, stage: 'RUNNING', result: null, startAt: now - 1000, endsAt: now + 50_000 } });
        expect(screen.getByText('Laufender Versuch')).toBeInTheDocument();
        expect(screen.queryByText(title)).not.toBeInTheDocument();
    });
});

describe('Zeitbalken', () => {
    const bar = (over = {}) => {
        const { container } = render(<TimerBar remainingMs={60_000} totalMs={60_000} countdownMs={0} countdownTotalMs={4000} over={false} paused={false} bar="bg-pink-400" big={false} {...over} />);
        const fill = container.querySelector<HTMLElement>('[style]')!;
        const out = { width: fill.style.width, color: fill.className.match(/bg-\S+/)![0], text: container.textContent };
        cleanup();
        return out;
    };
    test('beim kurzen Countdown läuft der Balken in der Farbe der Aufgabe mit', () => {
        expect(bar({ countdownMs: 2500 })).toEqual({ width: '50%', color: 'bg-pink-400', text: '2' });
        expect(bar({ countdownMs: 900 })).toEqual({ width: '0%', color: 'bg-pink-400', text: '0' });
    });
    test('rot erst bei den letzten 10 Sekunden', () => {
        expect(bar({ remainingMs: 10_500 }).color).toBe('bg-pink-400');
        expect(bar({ remainingMs: 10_000 }).color).toBe('bg-red-500');
    });
});

describe('Zeit um', () => {
    const live = (over = {}) => {
        const now = Date.now();
        return { ...playing, history: [], turn: { ...playing.turn, n: 4, stage: 'RUNNING', result: null, watchers: ['c', 'd'], startAt: now - 60_000, endsAt: now - 2000, ...over } };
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
    test('wer gefragt wird, sieht die Restzeit zum Antworten, rot erst bei 3 Sekunden, und wird nicht noch einmal gefragt', async () => {
        window.confirm = vi.fn(() => true);
        const now = Date.now();
        renderAs('c', live({ endsAt: now - 1500 }));
        expect(screen.getByRole('timer', { name: 'Noch 5 Sekunden zum Antworten' })).not.toHaveClass('bg-red-600');
        cleanup();
        renderAs('c', live({ endsAt: now - 3500 }));
        expect(screen.getByRole('timer', { name: 'Noch 3 Sekunden zum Antworten' })).toHaveClass('bg-red-600');
        await userEvent.click(screen.getByRole('button', { name: 'Nein' }));
        expect(window.confirm).not.toHaveBeenCalled();
        cleanup();
        renderAs('b', live());
        expect(screen.queryByRole('timer', { name: /zum Antworten/ })).not.toBeInTheDocument();
    });
    test('bei 0 läuft noch eine Sekunde: „Erraten“ geht normal, die Frage kommt erst danach', () => {
        renderAs('c', live({ endsAt: Date.now() - 300 }));
        expect(screen.getByRole('timer', { name: 'Noch 0 Sekunden' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Erraten' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Nein' })).not.toBeInTheDocument();
    });
    test('ohne Antwort zählt es nach der 0 als Zeitablauf, vorher nicht', () => {
        vi.useFakeTimers();
        renderAs('a', live());
        act(() => { vi.advanceTimersByTime(4500); });
        expect(results()).toEqual([]);
        act(() => { vi.advanceTimersByTime(1000); });
        expect(results()).toEqual(['zeit']);
    });
});

describe('Offene Runde', () => {
    const openTurn = { ...playing, turn: { ...playing.turn, n: 4, stage: 'CHOOSE', open: true, card: null, result: null } };
    test('jeder sieht sofort, dass alle raten und wie viele Felder es gibt', () => {
        for (const uid of ['a', 'b', 'd', 'f']) {
            renderAs(uid, openTurn);
            expect(screen.getByText('Offene Runde')).toBeInTheDocument();
            expect(screen.getByText('Alle Teams raten mit')).toBeInTheDocument();
            expect(screen.getByText(/zuerst errät/)).toBeInTheDocument();
            cleanup();
        }
        renderAs('b', { ...openTurn, turn: { ...openTurn.turn, open: false } });
        expect(screen.queryByText('Offene Runde')).not.toBeInTheDocument();
    });
});

describe('Spielende', () => {
    const results = (over: Record<string, unknown>) => renderAs('b', { ...playing, phase: 'RESULTS', times: { red: { 1: 30_000 }, blue: { 2: 12_340 } }, ...over });
    test('wer weiter über das Ziel hinaus ist, gewinnt', () => {
        results({ positions: { red: 52, blue: 50, green: 5 } });
        expect(screen.getByRole('heading', { name: 'Team Rot gewinnt!' })).toBeInTheDocument();
        expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([expect.stringContaining('Ziel +3'), expect.stringContaining('Ziel +1'), expect.stringContaining('Feld 5')]);
    });
    test('gleich viele Felder: von Haus aus Gleichstand', () => {
        results({ positions: { red: 51, blue: 51, green: 5 } });
        expect(screen.getByRole('heading', { name: 'Gleichstand!' })).toBeInTheDocument();
    });
    test('auf Wunsch gewinnt das im Schnitt schnellere Team, und die Zeiten stehen da', () => {
        results({ positions: { red: 51, blue: 51, green: 5 }, cfg: { ...playing.cfg, tiebreak: 'TIME' } });
        expect(screen.getByRole('heading', { name: 'Team Blau gewinnt!' })).toBeInTheDocument();
        expect(screen.getByText(/12,3 s/)).toBeInTheDocument();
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

    test('unbegrenzt überspringen: „Ganze Partie“ oder „Pro Zug“ steht dann nicht zur Wahl', () => {
        renderAs('a', { phase: 'SETUP', setup: { ...freshSetup, skips: 2 } });
        expect(screen.getByText('Pro Zug')).toBeInTheDocument();
        cleanup();
        renderAs('a', { phase: 'SETUP', setup: { ...freshSetup, skips: -1 } });
        expect(screen.queryByText('Pro Zug')).not.toBeInTheDocument();
        expect(screen.queryByText('Ganze Partie')).not.toBeInTheDocument();
        expect(screen.queryByText(/dieses Budget/)).not.toBeInTheDocument();
    });

    test('offene Runden sind aus, bis der Host eine Häufigkeit wählt', async () => {
        const teams = { red: ['a', 'b', 'c'], blue: ['d', 'e', 'f'] };
        const startedOpen = async (setup: object) => {
            cleanup();
            renderAs('a', { phase: 'SETUP', setup: { ...freshSetup, teams, ...setup } });
            await userEvent.click(screen.getByRole('button', { name: 'Spiel starten' }));
            return (vi.mocked(updateDoc).mock.calls.at(-1)![1] as unknown as { gameState: { turn: { open: boolean } } }).gameState.turn.open;
        };
        const random = vi.spyOn(Math, 'random').mockReturnValue(0);
        expect(await startedOpen({})).toBe(false);
        expect(await startedOpen({ openChance: 20 })).toBe(true);
        random.mockReturnValue(0.25);
        expect(await startedOpen({ openChance: 20 })).toBe(false);
        random.mockRestore();
    });

    test('beim Start wird eine Art für das Startfeld ausgelost, und der erste Zug nimmt sie', async () => {
        renderAs('a', { phase: 'SETUP', setup: { ...freshSetup, teams: { red: ['a', 'b', 'c'], blue: ['d', 'e', 'f'] } } });
        await userEvent.click(screen.getByRole('button', { name: 'Spiel starten' }));
        const { gameState } = vi.mocked(updateDoc).mock.calls.at(-1)![1] as unknown as { gameState: { startType: string; turn: { type: string } } };
        expect(['DRAW', 'MIME', 'EXPLAIN']).toContain(gameState.startType);
        expect(gameState.turn.type).toBe(gameState.startType);
    });
});
