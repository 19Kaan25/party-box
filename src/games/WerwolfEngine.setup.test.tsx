// Regeln der Werwolf-Einstellungen in beiden Modi: Rollenzahl, Erzähler, Sperren, was geschrieben wird.
// Kein Netzwerk: Patches landen im Halter aus test/engineHarness.
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WERWOLF_ROLES } from '../constants/gameData';
import { createInitialGameState } from '../constants/gameSetup';
import { renderEngine } from '../test/engineHarness';
import WerwolfEngine from './WerwolfEngine';
import type { Game } from './werwolfLogic';

vi.mock('../lib/firestoreBridge', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../lib/firestoreBridge')>()),
    updateDoc: vi.fn(),
}));

const ABCD = ['Anna', 'Ben', 'Cem', 'Dana'];
const ROLES = Object.values(WERWOLF_ROLES).map((role) => role.name);
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const tap = (name: string | RegExp) => userEvent.click(button(name));

const step = (role: string, more: boolean) => button(`${role} ${more ? 'erhöhen' : 'verringern'}`);
/** Der ausgewählte Erzähler. */
const narrator = () => within(screen.getByRole('group', { name: 'Erzähler' })).getByRole('button', { pressed: true });
const add = (role: string) => userEvent.click(step(role, true));
const remove = (role: string) => userEvent.click(step(role, false));
const rolesOf = (game: Game) => Object.values(game.playerState).map((p) => p.role).sort();

beforeEach(() => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    window.confirm = () => false;
});

describe('Jeder sein Handy', () => {
    const open = (names = ABCD, gameState: object = {}, uid?: string) =>
        renderEngine(WerwolfEngine, { names, uid, gameState: { ...createInitialGameState('WERWOLF'), ...gameState } });
    const start = () => button('Spiel starten');

    test('Voreinstellung (Werwolf, Dorfbewohner, Seherin) passt genau für 4 Personen', () => {
        for (const [names, ready] of [[ABCD.slice(0, 3), false], [ABCD, true], [[...ABCD, 'Emil'], false]] as const) {
            open([...names]);
            if (ready) expect(start()).toBeEnabled(); else expect(start()).toBeDisabled();
            cleanup();
        }
    });

    test('Start erst, wenn es genau eine Rolle pro Person ohne Erzähler gibt', async () => {
        const game = open([...ABCD, 'Emil']);
        await add('Hexe');
        expect(game.last()).toEqual({ 'gameState.setupRoleCounts': expect.objectContaining({ WERWOLF: 1, DORFBEWOHNER: 1, SEHERIN: 1, HEXE: 1, AMOR: 0 }) });
        expect(start()).toBeEnabled();
        await add('Jäger');
        expect(start()).toBeDisabled();
        await remove('Dorfbewohner');
        expect(start()).toBeEnabled();
        game.setPlayers(ABCD);
        expect(start()).toBeDisabled();
    });

    test('eine Rolle geht nie unter null', async () => {
        const game = open();
        await add('Amor');
        await remove('Amor');
        await remove('Amor');
        expect(game.lobby().gameState.setupRoleCounts).toMatchObject({ AMOR: 0 });
    });

    test('Erzähler: zuerst die erste Person, wählbar, geht er, rückt wieder die erste nach', async () => {
        const game = open([...ABCD, 'Emil']);
        expect(narrator()).toHaveTextContent('Anna');
        await tap('Cem');
        expect(game.last()).toEqual({ 'gameState.setupNarratorId': 'c' });
        expect(narrator()).toHaveTextContent('Cem');
        game.setPlayers(['Anna', 'Ben', 'Dana', 'Emil']);
        expect(narrator()).toHaveTextContent('Anna');
        await userEvent.click(start());
        expect(game.lobby().gameState).toMatchObject({ narrator: 'a', game: { playerState: { b: {}, d: {}, e: {} } } });
    });

    test('Start verteilt genau die gewählten Rollen, der Erzähler bekommt keine', async () => {
        const game = open(ABCD, { setupNarratorId: 'c', setupRoleCounts: { WERWOLF: 1, HEXE: 1, JAEGER: 1 } });
        await userEvent.click(start());
        const { phase, narrator: teller, game: play } = game.lobby().gameState as { phase: string; narrator: string; game: Game };
        expect([phase, teller]).toEqual(['PLAYING', 'c']);
        expect(Object.keys(play.playerState).sort()).toEqual(['a', 'b', 'd']);
        expect(rolesOf(play)).toEqual(['HEXE', 'JAEGER', 'WERWOLF']);
        expect(play.playerState.a).toMatchObject({ alive: true, inLove: false, deathReason: null });
        expect(play).toMatchObject({ dayNumber: 1, isDay: false, winner: null });
    });

    test('Mitspieler können Modus, Erzähler und Rollen nicht verstellen', async () => {
        const game = open(ABCD, {}, 'b');
        expect(narrator()).toBeDisabled();
        expect(button(/^Ein Handy/)).toBeDisabled();
        for (const role of ROLES) { await add(role); await remove(role); }
        expect(game.patches).toEqual([]);
    });
});

describe('Ein Handy', () => {
    const open = (names = ABCD, sd: object = {}, uid?: string) =>
        renderEngine(WerwolfEngine, { names, uid, gameState: { phase: 'SETUP', settings: { mode: 'SINGLE' }, sd: { step: 'SETUP', ...sd } } });
    const start = () => button('Spiel starten');
    const suggest = () => tap(/^Vorschlag/);
    const sd = (game: ReturnType<typeof open>) => game.lobby().gameState.sd as Record<string, never>;
    const addGuest = (name: string) => userEvent.type(screen.getByPlaceholderText(/Name ohne Account/), `${name}{Enter}`);

    test('Start nennt der Reihe nach, was fehlt: Personen, Erzähler, Rollenzahl, Werwolf', async () => {
        open(ABCD.slice(0, 3));
        const blocked = (reason: RegExp) => {
            expect(start()).toBeDisabled();
            expect(screen.getByText(reason)).toBeInTheDocument();
        };
        blocked(/mindestens 4/);
        await addGuest('Gustav');              // Gäste zählen mit
        blocked(/Bestimme .*Erzähler/);
        await tap('Gustav');                   // auch ein Gast darf erzählen
        blocked(/genau 3 Rollen/);
        for (let i = 0; i < 3; i++) await add('Dorfbewohner');
        blocked(/Ohne Werwolf/);
        await remove('Dorfbewohner');
        await add('Werwolf');
        expect(start()).toBeEnabled();
        await add('Hexe');
        blocked(/genau 3 Rollen/);
    });

    test.each([
        [3, { WERWOLF: 1, SEHERIN: 1, DORFBEWOHNER: 1 }],
        [4, { WERWOLF: 1, SEHERIN: 1, DORFBEWOHNER: 2 }],
        [5, { WERWOLF: 1, SEHERIN: 1, HEXE: 1, DORFBEWOHNER: 2 }],
        [6, { WERWOLF: 1, SEHERIN: 1, HEXE: 1, AMOR: 1, DORFBEWOHNER: 2 }],
        [7, { WERWOLF: 1, SEHERIN: 1, HEXE: 1, AMOR: 1, JAEGER: 1, DORFBEWOHNER: 2 }],
        [8, { WERWOLF: 2, SEHERIN: 1, HEXE: 1, AMOR: 1, JAEGER: 1, KLEINES_MAEDCHEN: 1, DORFBEWOHNER: 1 }],
        [12, { WERWOLF: 3, SEHERIN: 1, HEXE: 1, AMOR: 1, JAEGER: 1, KLEINES_MAEDCHEN: 1, DORFBEWOHNER: 4 }],
    ])('Rollenvorschlag für %i Mitspieler ohne Erzähler ist sofort spielbar', async (n, expected) => {
        const names = Array.from({ length: n + 1 }, (_, i) => `${'abcdefghijklm'[i]}-Person`);
        const game = open(names, { narratorKey: 'a' });
        await suggest();
        const counts = game.last()?.['gameState.sd.roleCounts'] as Record<string, number>;
        expect(Object.fromEntries(Object.entries(counts).filter(([, c]) => c > 0))).toEqual(expected);
        expect(start()).toBeEnabled();
    });

    test('Rollen bleiben, wenn jemand dazukommt oder geht, der Start wartet dann auf die Anpassung', async () => {
        const game = open(ABCD, { narratorKey: 'a' });
        await suggest();
        await addGuest('Gustav');
        expect(start()).toBeDisabled();
        await userEvent.click(button('Gustav spielt nicht mit'));
        expect(start()).toBeEnabled();
        expect(sd(game).roleCounts).toMatchObject({ WERWOLF: 1, SEHERIN: 1, DORFBEWOHNER: 1 });
    });

    test('wird der Erzähler herausgenommen, muss ein neuer bestimmt werden', async () => {
        const game = open([...ABCD, 'Emil'], { narratorKey: 'e', roleCounts: { WERWOLF: 1, DORFBEWOHNER: 2, SEHERIN: 1 } });
        expect(start()).toBeEnabled();
        await userEvent.click(button('Emil spielt nicht mit'));
        expect(game.last()).toMatchObject({ 'gameState.sd.narratorKey': null });
        expect(start()).toBeDisabled();
        expect(screen.getByText(/Bestimme .*Erzähler/)).toBeInTheDocument();
    });

    test('Sonderregeln: beide an, einzeln abschaltbar, und sie gelten für die Partie', async () => {
        const game = open(ABCD, { narratorKey: 'd', roleCounts: { WERWOLF: 1, HEXE: 1, AMOR: 1 } });
        await tap(/^Hexe darf sich selbst heilen/);
        expect(game.last()).toEqual({ 'gameState.sd.rules': { witchSelfHeal: false, amorFirstNightOnly: true } });
        await tap(/^Amor nur in der ersten Nacht/);
        await userEvent.click(start());
        expect(sd(game).rules).toEqual({ witchSelfHeal: false, amorFirstNightOnly: false });
    });

    test('Start schreibt Liste, Erzähler und Rollen, das Handy geht an die erste Person mit Rolle', async () => {
        const game = open(ABCD, { narratorKey: 'a', roleCounts: { WERWOLF: 1, HEXE: 1, SEHERIN: 1 } });
        await userEvent.click(start());
        expect(game.lobby().gameState).toMatchObject({
            phase: 'SINGLE_RUNNING',
            sd: { step: 'REVEAL', narratorKey: 'a', revealIndex: 0, revealStage: 'HANDOFF', roster: ABCD.map((name) => ({ name })) },
        });
        const play = sd(game).game as Game;
        expect(Object.keys(play.playerState).sort()).toEqual(['b', 'c', 'd']);
        expect(rolesOf(play)).toEqual(['HEXE', 'SEHERIN', 'WERWOLF']);
        expect(button('Ich bin Ben')).toBeInTheDocument();
    });

    test('Mitspieler sehen die Einstellungen live, nach dem Start weder Einstellungen noch Rollen', () => {
        const game = open(ABCD, {}, 'b');
        game.receive({ 'gameState.sd.narratorKey': 'a', 'gameState.sd.roleCounts': { WERWOLF: 1, DORFBEWOHNER: 2 } });
        expect(step('Werwolf', true)).toBeInTheDocument();
        const playerState = { b: { role: 'WERWOLF', alive: true } };
        game.receive({ 'gameState.phase': 'SINGLE_RUNNING', 'gameState.sd.step': 'REVEAL', 'gameState.sd.game': { playerState } });
        expect(screen.queryByRole('button', { name: /starten|Ich bin/ })).not.toBeInTheDocument();
    });
});

test('Moduswechsel: jeder Modus hat eigene Rollen und eigenen Erzähler, beide bleiben beim Hin und Zurück erhalten', async () => {
    const game = renderEngine(WerwolfEngine, { names: ABCD, gameState: createInitialGameState('WERWOLF') });
    await tap('Cem');
    await add('Hexe');
    await remove('Seherin');
    await tap(/^Ein Handy/);
    expect(game.last()).toEqual({ 'gameState.settings.mode': 'SINGLE', 'gameState.sd.step': 'SETUP' });
    expect(screen.getByText(/Bestimme .*Erzähler/)).toBeInTheDocument();
    await tap('Ben');
    await tap(/^Vorschlag/);
    await tap(/^Jeder sein Handy/);
    expect(game.lobby().gameState).toMatchObject({ phase: 'SETUP', settings: { mode: 'MULTI' }, setupNarratorId: 'c', setupRoleCounts: { HEXE: 1, SEHERIN: 0 } });
    expect(narrator()).toHaveTextContent('Cem');
    await tap(/^Ein Handy/);
    expect(button('Spiel starten')).toBeEnabled();
    expect(game.lobby().gameState.sd).toMatchObject({ narratorKey: 'b', roleCounts: { WERWOLF: 1, SEHERIN: 1, DORFBEWOHNER: 1 } });
});

describe('Startsperren in „Jeder sein Handy“', () => {
    const open = (names: string[], setupRoleCounts: object, uid?: string) =>
        renderEngine(WerwolfEngine, { names, uid, gameState: { ...createInitialGameState('WERWOLF'), setupRoleCounts } });
    const start = () => button('Spiel starten');

    test('zu dritt geht es nicht los, auch wenn die Rollen passen', () => {
        open(ABCD.slice(0, 3), { WERWOLF: 1, DORFBEWOHNER: 1 });
        expect(start()).toBeDisabled();
        expect(document.body).toHaveTextContent(/mindestens 4 Personen/);
    });

    test('ohne Werwolf geht es nicht los', async () => {
        open(ABCD, { DORFBEWOHNER: 3 });
        expect(start()).toBeDisabled();
        expect(document.body).toHaveTextContent(/Ohne Werwolf/);
        await remove('Dorfbewohner');
        await add('Werwolf');
        expect(start()).toBeEnabled();
    });
});

test.each(['MULTI', 'SINGLE'])('%s: Mitspieler können auch per Tastatur nicht starten', async (mode) => {
    const gameState = createInitialGameState('WERWOLF');
    const roles = { WERWOLF: 1, DORFBEWOHNER: 1, SEHERIN: 1 };
    const roster = ABCD.map((n) => ({ key: n, name: n, userId: n[0].toLowerCase() }));
    const game = renderEngine(WerwolfEngine, {
        names: ABCD, uid: 'b',
        gameState: { ...gameState, setupRoleCounts: roles, settings: { mode }, sd: { step: 'SETUP', roster, narratorKey: 'Anna', roleCounts: roles } },
    });
    expect(screen.queryByRole('button', { name: /starten/ })).not.toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    expect(game.patches).toEqual([]);
});

describe.each(['MULTI', 'SINGLE'])('Rollen in beiden Modi: %s', (mode) => {
    type Counts = Record<string, number>;
    const open = (names: string[], roles?: Counts) => renderEngine(WerwolfEngine, {
        names,
        gameState: {
            phase: 'SETUP', settings: { mode },
            ...(mode === 'MULTI' ? { setupRoleCounts: roles } : { sd: { step: 'SETUP', narratorKey: 'a', ...(roles && { roleCounts: roles }) } }),
        },
    });
    const saved = (game: ReturnType<typeof open>) => {
        const { setupRoleCounts, sd } = game.lobby().gameState as { setupRoleCounts: Counts; sd: { roleCounts: Counts } };
        return mode === 'MULTI' ? setupRoleCounts : sd.roleCounts;
    };

    test('Vorschlag passt zur Zahl der Mitspieler ohne Erzähler und ist sofort spielbar', async () => {
        const game = open([...ABCD, 'Emil', 'Fina'], { WERWOLF: 1 });
        expect(button('Spiel starten')).toBeDisabled();
        await tap('Vorschlag für 5 Mitspieler');
        expect(saved(game)).toEqual({ WERWOLF: 1, SEHERIN: 1, HEXE: 1, AMOR: 0, JAEGER: 0, KLEINES_MAEDCHEN: 0, DORFBEWOHNER: 2 });
        expect(button('Spiel starten')).toBeEnabled();
    });

    test('Sonderrollen gibt es höchstens einmal, Werwölfe und Dorfbewohner mehrmals', async () => {
        open(ABCD, { WERWOLF: 1, DORFBEWOHNER: 1 });
        for (const role of ['Seherin', 'Hexe', 'Amor', 'Jäger', 'Kleines Mädchen']) {
            await add(role);
            expect(step(role, true)).toBeDisabled();
        }
        for (const role of ['Werwolf', 'Dorfbewohner']) {
            await add(role);
            expect(step(role, true)).toBeEnabled();
        }
    });

    test('früher gespeicherte doppelte Sonderrollen werden zu Dorfbewohnern, der Start bleibt möglich', async () => {
        const game = open([...ABCD, 'Emil'], { WERWOLF: 1, HEXE: 3 });
        expect(step('Hexe', true)).toBeDisabled();
        await userEvent.click(button('Spiel starten'));
        const { game: multi, sd } = game.lobby().gameState as { game?: Game; sd?: { game: Game } };
        expect(rolesOf(multi ?? sd!.game)).toEqual(['DORFBEWOHNER', 'DORFBEWOHNER', 'HEXE', 'WERWOLF']);
    });

    test('zu viele Werwölfe: gesperrt mit Grund', () => {
        open(ABCD, { WERWOLF: 3 });
        expect(button('Spiel starten')).toBeDisabled();
        expect(screen.getByText(/Zu viele Werwölfe/)).toBeInTheDocument();
    });

    test('ein Tipp auf den schon gewählten Modus ändert nichts', async () => {
        const game = open(ABCD);
        const current = button(mode === 'MULTI' ? 'Jeder sein Handy' : 'Ein Handy');
        expect(current).toHaveAttribute('aria-pressed', 'true');
        await userEvent.click(current);
        expect(game.patches).toEqual([]);
    });
});

test('Ein Handy: „Weitere Regeln“ bleiben beim Mitspieler offen, wenn der Host Liste, Erzähler oder Rollen ändert', () => {
    const game = renderEngine(WerwolfEngine, { names: ABCD, uid: 'b', gameState: { phase: 'SETUP', settings: { mode: 'SINGLE' }, sd: { step: 'SETUP' } } });
    const rules = () => screen.getByText('Weitere Regeln').closest('details');
    const before = rules();   // neu aufgebaut wäre es wieder zu
    game.receive({
        'gameState.sd.roster': [{ key: 'guest-1', name: 'Oma', userId: null }],
        'gameState.sd.narratorKey': 'guest-1',
        'gameState.sd.roleCounts': { WERWOLF: 2 },
        'gameState.sd.rules': { witchSelfHeal: false, amorFirstNightOnly: false },
    });
    expect(narrator()).toHaveTextContent('Oma');
    expect(screen.getByText('Werwolf', { selector: 'span' }).closest('li')).toHaveTextContent('2');
    expect(screen.getByRole('button', { name: 'Hexe darf sich selbst heilen', hidden: true })).toHaveAttribute('aria-pressed', 'false');
    expect(rules()).toBe(before);
});
