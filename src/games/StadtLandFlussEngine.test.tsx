// Regeln des Einstellungsbildschirms von Stadt Land Fluss: Vorgaben, Grenzen, Teams und was beim Start gilt.
import { describe, expect, test, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { ALPHABET } from '../utils/helpers';
import { button, buttons, field, fill, renderSetup, tap } from '../test/renderSetup';
import StadtLandFlussEngine from './StadtLandFlussEngine';

vi.mock('../lib/firestoreBridge', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../lib/firestoreBridge')>()),
    updateDoc: vi.fn(),
}));

const open = (options: Parameters<typeof renderSetup>[1]) => renderSetup(StadtLandFlussEngine, options);
const TWO = { red: ['a', 'b'], blue: ['c', 'd'] };
const timer = () => field(/Eigene Zeit/);
const newCategory = () => field(/Neue Kategorie/);

test('Standardwerte: 3 Runden, 90 Sekunden, jeder für sich, alle stimmen ab', async () => {
    const before = Date.now();
    const state = await open({ players: 2 }).start();
    expect(state).toMatchObject({
        phase: 'STARTING', categories: ['Stadt', 'Land', 'Fluss'], maxRounds: 3, timerLimit: 90, currentRound: 1, excludedLetters: [],
        mode: 'SOLO', referee: 'VOTE', balance: true, teams: null, gameScores: {}, teamScores: {}, answers: {}, votes: {},
    });
    expect(ALPHABET).toContain(state!.letter);
    expect(state!.usedLetters).toEqual([state!.letter]);
    expect(state!.startTimestamp as number).toBeGreaterThanOrEqual(before + 4000);
});

test('ein neues Spiel übernimmt die Werte der letzten Partie und fängt bei null an', async () => {
    const last = { categories: ['Tier'], maxRounds: 7, timerLimit: 120, excludedLetters: ['Q'], gameScores: { a: 50 }, usedLetters: ['B'], currentRound: 7 };
    const state = await open({ players: 2, state: last }).start();
    expect(state).toMatchObject({ categories: ['Tier'], maxRounds: 7, timerLimit: 120, excludedLetters: ['Q'], currentRound: 1, gameScores: {} });
    expect(state!.usedLetters).toHaveLength(1);
});

describe('Runden und Zeit', () => {
    test.each([['10', 30], ['999', 240], ['60', 60], ['', 90]])('Zeit „%s“ ergibt %i Sekunden', async (typed, limit) => {
        const game = open({ players: 2 });
        await fill(timer(), typed);
        expect((await game.start())!.timerLimit).toBe(limit);
    });

    test('was angezeigt wird, wird auch gespielt: zu kleine Zeit springt beim Verlassen auf 30', async () => {
        const game = open({ players: 2 });
        await fill(timer(), '10');
        await userEvent.tab();
        expect(timer()).toHaveValue('30');
        expect((await game.start())!.timerLimit).toBe(30);
    });

    test('Runden: mindestens 1, höchstens 26', async () => {
        const game = open({ players: 2, setup: { rounds: 2 } });
        await tap('Runden verringern');
        expect(button('Runden verringern')).toBeDisabled();
        expect((await game.start())!.maxRounds).toBe(1);
        await tap('Runden erhöhen', 'Runden erhöhen');
        expect((await game.start())!.maxRounds).toBe(3);
    });

    test.each([['', 3], ['0', 1], ['500', 26], ['12', 12]])('alte Lobby mit Runden „%s“: gespielt werden %i', async (rounds, max) => {
        const game = open({ players: 2, setup: { rounds } });
        expect((await game.start())!.maxRounds).toBe(max);
        if (max === 26) expect(button('Runden erhöhen')).toBeDisabled();
    });
});

describe('Buchstaben', () => {
    test('ausgeschlossene kommen nicht dran, nochmal antippen nimmt sie wieder auf', async () => {
        const game = open({ players: 2, setup: { excludedLetters: ALPHABET.filter((l) => l !== 'M' && l !== 'N') } });
        await tap('N');
        expect(await game.start()).toMatchObject({ letter: 'M' });
        await tap('N', 'M');
        expect(await game.start()).toMatchObject({ letter: 'N' });
    });

    test('ohne einen einzigen Buchstaben kein Start', async () => {
        const game = open({ players: 2, setup: { excludedLetters: ALPHABET } });
        await game.expectBlocked(/mindestens einen Buchstaben/);
        await tap('Q');
        expect(await game.start()).toMatchObject({ letter: 'Q' });
    });
});

describe('Kategorien', () => {
    test('eigene hinzufügen: ohne Leerzeichen am Rand, keine leere, keine doppelte', async () => {
        const game = open({ players: 2 });
        await fill(newCategory(), '  Pizzabelag {Enter}');
        await fill(newCategory(), 'Stadt{Enter}');
        await fill(newCategory(), '   {Enter}');
        expect((await game.start())!.categories).toEqual(['Stadt', 'Land', 'Fluss', 'Pizzabelag']);
    });

    test('entfernen, ohne eine einzige kein Start', async () => {
        const game = open({ players: 2, setup: { categories: ['Stadt', 'Land'] } });
        await tap('Stadt entfernen');
        expect((await game.start())!.categories).toEqual(['Land']);
        await tap('Land entfernen');
        expect(game.saved().categories).toEqual([]);
    });

    test('ohne Kategorie kein Start', async () => {
        await open({ players: 2, setup: { categories: [] } }).expectBlocked(/mindestens eine Kategorie/);
    });

    test('Groß und klein ist dieselbe Kategorie', async () => {
        const game = open({ players: 2 });
        await fill(newCategory(), 'stadt{Enter}');
        await fill(newCategory(), 'TIER{Enter}');
        await fill(newCategory(), 'tier{Enter}');
        expect((await game.start())!.categories).toEqual(['Stadt', 'Land', 'Fluss', 'TIER']);
    });

    test('aus der Liste: zeigt an, was schon gewählt ist, Antippen wählt sofort an oder ab', async () => {
        const game = open({ players: 2, setup: { categories: ['Stadt', 'Land', 'Eigene'] } });
        await tap('Aus Liste');
        expect(button('Stadt')).toHaveAttribute('aria-pressed', 'true');
        expect(button('Tier')).toHaveAttribute('aria-pressed', 'false');
        await tap('Tier', 'Beruf', 'Beruf', 'Film', 'Land', 'Fertig');
        expect(buttons('Tier')).toHaveLength(0);
        expect((await game.start())!.categories).toEqual(['Stadt', 'Eigene', 'Tier', 'Film']);
    });

    test('Zufall nimmt eine, die noch fehlt', async () => {
        const random = vi.spyOn(Math, 'random').mockReturnValue(0);
        const game = open({ players: 2 });
        await tap('Zufall');
        random.mockRestore();
        expect((await game.start())!.categories).toEqual(['Stadt', 'Land', 'Fluss', 'Vorname']);
    });
});

describe('Teams', () => {
    test('erst ab 4 Spielern, darunter spielt wieder jeder für sich', async () => {
        const game = open({ players: 4, setup: { mode: 'TEAMS', teams: TWO } });
        expect(await game.start()).toMatchObject({ mode: 'TEAMS', teams: TWO });
        game.setPlayers(3);
        expect(buttons('Teams')).toHaveLength(0);
        expect(await game.start()).toMatchObject({ mode: 'SOLO', teams: null });
    });

    test('beim ersten Wechsel auf Teams sind gleich alle verteilt', async () => {
        const game = open({ players: 5 });
        await tap('Teams');
        const { teams } = (await game.start())! as unknown as { teams: Record<string, string[]> };
        expect(Object.values(teams).map((t) => t.length)).toEqual([3, 2]);
        expect(Object.values(teams).flat().sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
    });

    test('eine vorhandene Einteilung bleibt beim Wechsel erhalten', async () => {
        const game = open({ players: 4, setup: { teams: TWO } });
        await tap('Teams');
        expect((await game.start())!.teams).toEqual(TWO);
        await tap('Jeder gegen jeden');
        expect((await game.start())!.teams).toBeNull();
    });

    test('wer in keinem Team ist, sperrt den Start', async () => {
        await open({ players: 5, setup: { mode: 'TEAMS', teams: TWO } }).expectBlocked(/nicht in einem Team.*Emil/);
    });

    test('ein Team mit nur einer Person sperrt den Start', async () => {
        await open({ players: 4, setup: { mode: 'TEAMS', teams: { red: ['a', 'b', 'c'], blue: ['d'] } } }).expectBlocked(/mindestens 2/);
    });

    test('Ausgleich gibt es nur mit Teams und lässt sich abschalten', async () => {
        const game = open({ players: 4, setup: { teams: TWO } });
        expect(buttons('Aus')).toHaveLength(0);
        await tap('Teams', 'Aus');
        expect((await game.start())!.balance).toBe(false);
        await tap('An');
        expect((await game.start())!.balance).toBe(true);
    });
});

test('allein geht es nicht los', async () => {
    await open({ players: 1 }).expectBlocked(/mindestens 2 Spieler/);
});

test('wer entscheidet: Host oder alle', async () => {
    const game = open({ players: 2 });
    await tap('Host entscheidet');
    expect((await game.start())!.referee).toBe('HOST');
    await tap('Alle stimmen ab');
    expect((await game.start())!.referee).toBe('VOTE');
});

test('Mitspieler können nichts ändern und nicht starten', async () => {
    await open({ players: 4, setup: { mode: 'TEAMS', teams: TWO }, as: 'b' }).expectReadOnly();
});
