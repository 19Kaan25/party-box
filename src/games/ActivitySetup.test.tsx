// Regeln des Einstellungsbildschirms von Activity: was man einstellen darf, was den Start sperrt, was beim Start gilt.
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { button, buttons, field, fill, renderSetup, tap } from '../test/renderSetup';
import ActivityEngine from './ActivityEngine';

vi.mock('../lib/firestoreBridge', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../lib/firestoreBridge')>()),
    updateDoc: vi.fn(),
}));

const open = (options: Parameters<typeof renderSetup>[1]) => renderSetup(ActivityEngine, options);
const TWO = { red: ['a', 'b'], blue: ['c', 'd'] };
const ALL_CATEGORIES = ['zuhause', 'essen', 'berufe', 'unterwegs', 'tiere', 'natur', 'sport_spiele', 'freizeit'];
// Der zweite Name ist der des gemeinsamen Steppers aus SetupShell.
const LESS = /weniger überspringen|überspring.* verringern/i;
const MORE = /mehr überspringen|überspring.* erhöhen/i;

beforeEach(() => localStorage.setItem('activity-intro-v1', '1'));

describe('Spielerzahl', () => {
    test('unter 3 Spielern kein Start', async () => {
        await open({ players: 2 }).expectBlocked(/mindestens 3/);
    });

    test('zu dritt spielt jeder für sich: keine Teams, keine offenen Runden, eigene Standardwerte', async () => {
        const game = open({ players: 3 });
        expect(buttons('Neu mischen')).toHaveLength(0);
        expect(buttons(/^\d Teams$/)).toHaveLength(0);
        expect(buttons('Immer')).toHaveLength(0);
        const state = await game.start();
        expect(state).toMatchObject({ phase: 'PLAYING', three: true, goal: 33, cfg: { watcher: 'ONE_PLAYER', length: 4 } });
        expect(Object.values(state!.teams).flat().sort()).toEqual(['a', 'b', 'c']);
        expect(Object.keys(state!.teams)).toHaveLength(3);
    });

    test('zu dritt gibt es beim Aufpasser nur An und Aus', async () => {
        const game = open({ players: 3 });
        expect(buttons('Alle Gegner')).toHaveLength(0);
        await tap('Aus');
        expect((await game.start())!.cfg).toMatchObject({ watcher: 'NONE' });
    });

    test('zu dritt ist eine früher eingestellte offene Runde wirkungslos', async () => {
        const state = await open({ players: 3, setup: { openChance: 100 } }).start();
        expect(state!.turn).toMatchObject({ open: false });
    });

    test('ab 4 Spielern Teams mit den Standardwerten', async () => {
        const setup = { teams: TWO };
        const state = await open({ players: 4, setup }).start();
        expect(state).toMatchObject({
            phase: 'PLAYING', three: false, goal: 49, teams: TWO, positions: { red: 0, blue: 0 }, skipsLeft: { red: 2, blue: 2 }, history: [], appliedN: 0, setup,
            cfg: { teamCount: 2, watcher: 'OPPONENTS', skips: 2, skipScope: 'GAME', referee: 'HOST', seconds: 60, openChance: 0, tiebreak: 'SHARED', length: 6 },
        });
        expect((state!.cfg as { categories: string[] }).categories).toEqual(ALL_CATEGORIES);
    });
});

describe('Teams', () => {
    test('erst einteilen, dann starten', async () => {
        const game = open({ players: 4 });
        await game.expectBlocked(/nicht in einem Team.*Anna, Ben, Cem, Dana/);
        await tap('Neu mischen');
        const { teams } = (await game.start())! as unknown as { teams: Record<string, string[]> };
        expect(Object.values(teams).map((t) => t.length)).toEqual([2, 2]);
    });

    test('ein Team mit nur einer Person sperrt den Start', async () => {
        await open({ players: 4, setup: { teams: { red: ['a', 'b', 'c'], blue: ['d'] } } }).expectBlocked(/mindestens 2/);
    });

    test('kommt jemand dazu, muss er erst in ein Team', async () => {
        const game = open({ players: 4, setup: { teams: TWO } });
        game.setPlayers(5);
        await game.expectBlocked(/nicht in einem Team.*Emil/);
        await tap('Emil');
        expect((await game.start())!.teams).toEqual({ red: ['a', 'b', 'e'], blue: ['c', 'd'] });
    });

    test.each([[5, 2], [6, 3], [7, 3], [8, 4]])('%i Spieler: höchstens %i Teams', (players, max) => {
        open({ players });
        expect(buttons(/^\d Teams$/).map((b) => b.textContent)).toEqual([2, 3, 4].slice(0, max - 1).map((n) => `${n} Teams`));
    });

    test('andere Teamzahl verteilt alle neu', async () => {
        const game = open({ players: 6, setup: { teams: { red: ['a', 'b', 'c'], blue: ['d', 'e', 'f'] } } });
        await tap('3 Teams');
        const { teams, cfg } = (await game.start())! as unknown as { teams: Record<string, string[]>; cfg: object };
        expect(cfg).toMatchObject({ teamCount: 3 });
        expect(Object.entries(teams).map(([k, t]) => [k, t.length])).toEqual([['red', 2], ['blue', 2], ['green', 2]]);
        expect(Object.values(teams).flat().sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    });

    test('gehen Spieler und es reicht nicht mehr für 3 Teams, muss das dritte Team neu verteilt werden', async () => {
        const game = open({ players: 6, setup: { teamCount: 3, teams: { red: ['a', 'f'], blue: ['b', 'c'], green: ['d', 'e'] } } });
        game.setPlayers(5);
        await game.expectBlocked(/nicht in einem Team.*Dana, Emil/);
        await tap('Neu mischen');
        expect(Object.keys((await game.start())!.teams)).toEqual(['red', 'blue']);
    });

    test('Teams leeren', async () => {
        const game = open({ players: 4, setup: { teams: TWO } });
        await tap('Teams leeren');
        expect(game.saved().teams).toEqual({ red: [], blue: [] });
    });
});

describe('Einstellungen', () => {
    test.each([['Kurz', 25], ['Mittel', 33], ['Lang', 49]])('Spiellänge %s: Ziel auf Feld %i', async (name, goal) => {
        const game = open({ players: 4, setup: { teams: TWO, length: name === 'Lang' ? 3 : 6 } });
        await tap(name);
        expect((await game.start())!.goal).toBe(goal);
    });

    test('jede Auswahl gilt in der Partie', async () => {
        const game = open({ players: 4, setup: { teams: TWO } });
        await tap('Ein Gegnerteam', 'Schnelleres Team gewinnt', 'Gruppe stimmt ab', 'Pro Zug', '20 %', '45 s');
        expect((await game.start())!.cfg).toMatchObject({ watcher: 'ONE_TEAM', tiebreak: 'TIME', referee: 'VOTE', skipScope: 'TURN', openChance: 20, seconds: 45 });
        await tap('Ein Aufpasser', 'Gleichstand', 'Kein Schiedsrichter', 'Ganze Partie', 'Immer');
        expect((await game.start())!.cfg).toMatchObject({ watcher: 'ONE_PLAYER', tiebreak: 'SHARED', referee: 'OFF', skipScope: 'GAME', openChance: 100 });
        await tap('Am Tisch', 'Host korrigiert');
        expect((await game.start())!.cfg).toMatchObject({ watcher: 'NONE', referee: 'HOST' });
    });

    test('eigene Zeit: höchstens 600 Sekunden, gilt auch, wenn man direkt aus dem Feld heraus startet', async () => {
        const game = open({ players: 4, setup: { teams: TWO } });
        await fill(field(/Eigene Zeit/), '999');
        expect((await game.start())!.cfg).toMatchObject({ seconds: 600 });
    });

    test('Überspringen: 0 bis 99 oder unbegrenzt, das Budget bekommt jedes Team', async () => {
        const game = open({ players: 4, setup: { teams: TWO, skips: 1 } });
        await tap(LESS);
        expect(button(LESS)).toBeDisabled();
        expect((await game.start())!.skipsLeft).toEqual({ red: 0, blue: 0 });
        await tap(/Unbegrenzt/);
        expect(button(MORE)).toBeDisabled();
        expect((await game.start())!.skipsLeft).toEqual({ red: -1, blue: -1 });
        await tap(/Unbegrenzt/);
        expect(game.saved().skips).toBe(2);
    });

    test('Überspringen: bei 99 ist Schluss', async () => {
        const game = open({ players: 4, setup: { skips: 98 } });
        await tap(MORE);
        expect(game.saved().skips).toBe(99);
        expect(button(MORE)).toBeDisabled();
    });

    test('Kategorien: abwählen, ohne eine einzige kein Start', async () => {
        const game = open({ players: 4, setup: { teams: TWO, categories: ['essen', 'tiere'] } });
        await tap('Essen');
        expect((await game.start())!.cfg).toMatchObject({ categories: ['tiere'] });
        await tap('Sport', 'Tiere');
        expect(game.saved().categories).toEqual(['sport_spiele']);
        await tap('Sport');
        expect(game.saved().categories).toEqual([]);
        expect(button(/^Spiel starten/)).toBeDisabled();
        expect(document.body).toHaveTextContent(/mindestens eine Kategorie/);
    });

    test('Kategorien einer alten Lobby, die es nicht mehr gibt, zählen nicht', async () => {
        expect((await open({ players: 4, setup: { teams: TWO, categories: ['alltag', 'essen'] } }).start())!.cfg).toMatchObject({ categories: ['essen'] });
    });
});

test('Mitspieler können nichts ändern und nicht starten', async () => {
    await open({ players: 4, setup: { teams: TWO }, as: 'b' }).expectReadOnly();
});
