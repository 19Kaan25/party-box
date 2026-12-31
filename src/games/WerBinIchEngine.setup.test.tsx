// Regeln der Einstellungen von „Wer bin ich?“ bis zur Eingabe der Begriffe.
// Kein Netzwerk: Patches landen im Halter aus test/engineHarness.
import { beforeEach, expect, test, vi } from 'vitest';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createInitialGameState } from '../constants/gameSetup';
import { renderEngine } from '../test/engineHarness';
import WerBinIchEngine from './WerBinIchEngine';

vi.mock('../lib/firestoreBridge', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../lib/firestoreBridge')>()),
    updateDoc: vi.fn(),
}));

const ABCD = ['Anna', 'Ben', 'Cem', 'Dana'];
const CIRCLE = { a: 'b', b: 'c', c: 'd', d: 'a' };
const open = (gameState: object = {}, uid?: string, names = ABCD) =>
    renderEngine(WerBinIchEngine, { names, uid, gameState: { ...createInitialGameState('WER_BIN_ICH'), ...gameState } });
type View = ReturnType<typeof open>;
const assignments = (game: View) => game.lobby().gameState.setupAssignments as Record<string, string>;
const next = () => screen.getByRole('button', { name: /Eingabe|starten/ });
/** Auswahl „X schreibt für …“: per Name, solange die Felder keinen haben über die Reihenfolge der Spieler. */
const targetOf = (name: string) => {
    const all = screen.getAllByRole('combobox');
    return all.find((s) => s.getAttribute('aria-label')?.includes(name)) ?? all[ABCD.indexOf(name)];
};
/** Jeder schreibt für genau eine andere Person, und für jede schreibt genau eine. */
const expectFair = (map: Record<string, string>, ids: string[]) => {
    expect(Object.keys(map).sort()).toEqual(ids);
    expect(Object.values(map).sort()).toEqual(ids);
    for (const [writer, target] of Object.entries(map)) expect(target).not.toBe(writer);
};

beforeEach(() => { vi.spyOn(Math, 'random').mockReturnValue(0); });

test('Voreinstellung ist der zufällige Pool, die Zuweisung wird nicht gezeigt und nicht mitgegeben', async () => {
    const game = open();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    await userEvent.click(next());
    expect(game.last()).toEqual({ 'gameState.phase': 'INPUT', 'gameState.mode': 'POOL', 'gameState.assignments': null, 'gameState.inputArray': [] });
});

test('gezielte Zuweisung: von selbst fair im Kreis, der Start gibt sie weiter', async () => {
    const game = open();
    await userEvent.click(screen.getByText(/Gezielte Zuweisung/));
    expect(game.last()).toEqual({ 'gameState.setupMode': 'TARGETED' });
    expectFair(assignments(game), ['a', 'b', 'c', 'd']);
    await userEvent.click(next());
    expect(game.last()).toEqual({
        'gameState.phase': 'INPUT', 'gameState.mode': 'TARGETED', 'gameState.assignments': assignments(game), 'gameState.inputArray': [],
    });
});

test('Ziel ändern tauscht: wer das Ziel vorher hatte, bekommt das alte', async () => {
    const game = open({ setupMode: 'TARGETED', setupAssignments: CIRCLE });
    expect(targetOf('Anna')).toHaveValue('b');
    await userEvent.selectOptions(targetOf('Anna'), 'd');
    expect(assignments(game)).toEqual({ a: 'd', b: 'c', c: 'b', d: 'a' });
    expectFair(assignments(game), ['a', 'b', 'c', 'd']);
});

test('niemand kann sich selbst als Ziel wählen', () => {
    open({ setupMode: 'TARGETED', setupAssignments: CIRCLE });
    for (const name of ABCD) {
        expect(within(targetOf(name)).getAllByRole('option').map((o) => o.textContent)).toEqual(ABCD.filter((n) => n !== name));
    }
});

test('eigene Zuweisung bleibt beim Moduswechsel, wird aber neu gemischt, sobald jemand kommt oder geht', async () => {
    const own = { a: 'c', c: 'a', b: 'd', d: 'b' };
    const game = open({ setupMode: 'TARGETED', setupAssignments: own });
    await userEvent.click(screen.getByText(/Zufälliger Pool/));
    await userEvent.click(screen.getByText(/Gezielte Zuweisung/));
    expect(assignments(game)).toEqual(own);
    game.setPlayers([...ABCD, 'Emil']);
    expectFair(assignments(game), ['a', 'b', 'c', 'd', 'e']);
    game.setPlayers(ABCD.slice(0, 3));
    expectFair(assignments(game), ['a', 'b', 'c']);
});

test('Mitspieler verstellen weder Modus noch Zuweisung, und nur der Host mischt', async () => {
    const game = open({}, 'b');
    await userEvent.click(screen.getByText(/Gezielte Zuweisung/));
    cleanup();
    const targeted = open({ setupMode: 'TARGETED', setupAssignments: CIRCLE }, 'b');
    await userEvent.selectOptions(targetOf('Anna'), 'd');
    targeted.setPlayers([...ABCD, 'Emil']);
    expect([...game.patches, ...targeted.patches]).toEqual([]);
});

test('Eingabe: im Pool zwei Begriffe, bei der Zuweisung einer, ohne Leerzeichen am Rand', async () => {
    const send = () => screen.getByRole('button', { name: /Abschicken/ });
    const pool = open();
    await userEvent.click(next());
    await userEvent.type(screen.getByPlaceholderText(/Merkel/), ' Yoda ');
    expect(send()).toBeDisabled();
    await userEvent.type(screen.getByPlaceholderText(/Batman/), 'Elsa');
    await userEvent.click(send());
    expect(pool.lobby().gameState.inputArray).toEqual([{ userId: 'a', words: ['Yoda', 'Elsa'] }]);
    cleanup();

    const targeted = open({ setupMode: 'TARGETED', setupAssignments: CIRCLE });
    await userEvent.click(next());
    expect(screen.queryByPlaceholderText(/Batman/)).not.toBeInTheDocument();
    expect(screen.getAllByText(/für Ben/).length).toBeGreaterThan(0);
    await userEvent.type(screen.getByPlaceholderText(/Merkel/), 'Yoda');
    await userEvent.click(send());
    expect(targeted.lobby().gameState.inputArray).toEqual([{ userId: 'a', words: ['Yoda'] }]);
});

test('zu dritt das Ziel ändern: niemand schreibt danach für sich selbst', async () => {
    const game = open({ setupMode: 'TARGETED', setupAssignments: { a: 'b', b: 'c', c: 'a' } }, undefined, ABCD.slice(0, 3));
    await userEvent.selectOptions(targetOf('Anna'), 'c');
    expect(assignments(game).a).toBe('c');
    expectFair(assignments(game), ['a', 'b', 'c']);
});

test('Mitspieler können auch per Tastatur nicht starten', async () => {
    const game = open({}, 'b');
    const start = screen.queryByRole('button', { name: /Eingabe|starten/ });
    if (start) { start.focus(); await userEvent.keyboard('{Enter}'); }
    expect(game.patches).toEqual([]);
});

test('allein geht es nicht los, ab zwei Spielern schon', async () => {
    const alone = open({}, undefined, ['Anna']);
    expect(next()).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('mindestens 2 Spieler');
    await userEvent.click(next());
    expect(alone.patches).toEqual([]);
    alone.setPlayers(['Anna', 'Ben']);
    await userEvent.click(next());
    expect(alone.lobby().gameState.phase).toBe('INPUT');
});

test('jedes Auswahlfeld sagt, wer schreibt, und die gewählte Art ist erklärt', () => {
    open({ setupMode: 'TARGETED', setupAssignments: CIRCLE });
    for (const name of ABCD) expect(screen.getByRole('combobox', { name: `${name} schreibt für` })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gezielte Zuweisung' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/heimlich einen Begriff/)).toBeInTheDocument();
});

test('Pool: beim Verteilen bekommt niemand seinen eigenen Begriff', async () => {
    const inputArray = [{ userId: 'a', words: ['A1', 'A2'] }, { userId: 'b', words: ['B1', 'B2'] }];
    for (const random of [0, 0.3, 0.6, 0.99]) {
        vi.spyOn(Math, 'random').mockReturnValue(random);
        const game = open({ phase: 'INPUT', mode: 'POOL', assignments: null, inputArray }, undefined, ['Anna', 'Ben']);
        await userEvent.click(screen.getByRole('button', { name: /Spiel starten/ }));
        const { playerState } = game.lobby().gameState as { playerState: Record<string, { word: string }> };
        expect(playerState.a.word).toMatch(/^B/);
        expect(playerState.b.word).toMatch(/^A/);
        cleanup();
    }
});
