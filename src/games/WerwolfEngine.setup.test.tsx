// Regeln der Werwolf-Einstellungen in beiden Modi: Rollenzahl, Erzähler, Sperren, was geschrieben wird.
// Kein Netzwerk: Patches landen im Halter aus test/engineHarness.
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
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

const FIVE = ['Anna', 'Ben', 'Cem', 'Dana', 'Emil'];
/** Alle Sonderregeln abgewählt. */
const OFF = { witchSelfHeal: false, witchOnePotion: false, seerExactRole: false };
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
    const open = (names = FIVE, gameState: object = {}, uid?: string) =>
        renderEngine(WerwolfEngine, { names, uid, gameState: { ...createInitialGameState('WERWOLF'), ...gameState } });
    const start = () => button('Spiel starten');

    test('Start erst, wenn es genau eine Rolle pro Person ohne Erzähler gibt', async () => {
        const game = open();
        expect(start()).toBeEnabled();
        await add('Hexe');
        expect(game.last()).toEqual({ 'gameState.setupRoleCounts': expect.objectContaining({ WERWOLF: 1, DORFBEWOHNER: 2, SEHERIN: 1, HEXE: 1, AMOR: 0 }) });
        expect(start()).toBeDisabled();
        await remove('Dorfbewohner');
        expect(start()).toBeEnabled();
        game.setPlayers([...FIVE, 'Fina']);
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
        const game = open([...FIVE, 'Fina']);
        expect(narrator()).toHaveTextContent('Anna');
        await tap('Cem');
        expect(game.last()).toEqual({ 'gameState.setupNarratorId': 'c' });
        expect(narrator()).toHaveTextContent('Cem');
        game.setPlayers(['Anna', 'Ben', 'Dana', 'Emil', 'Fina']);
        expect(narrator()).toHaveTextContent('Anna');
        await userEvent.click(start());
        expect(game.lobby().gameState).toMatchObject({ narrator: 'a', game: { playerState: { b: {}, d: {}, e: {}, f: {} } } });
    });

    test('Start verteilt genau die gewählten Rollen, der Erzähler bekommt keine', async () => {
        const game = open(FIVE, { setupNarratorId: 'c', setupRoleCounts: { WERWOLF: 1, HEXE: 1, JAEGER: 1, SEHERIN: 1 } });
        await userEvent.click(start());
        const { phase, narrator: teller, game: play } = game.lobby().gameState as { phase: string; narrator: string; game: Game };
        expect([phase, teller]).toEqual(['PLAYING', 'c']);
        expect(Object.keys(play.playerState).sort()).toEqual(['a', 'b', 'd', 'e']);
        expect(rolesOf(play)).toEqual(['HEXE', 'JAEGER', 'SEHERIN', 'WERWOLF']);
        expect(play.playerState.a).toMatchObject({ alive: true, inLove: false, deathReason: null });
        expect(play).toMatchObject({ dayNumber: 1, isDay: false, winner: null });
    });

    test('Mitspieler können Modus, Erzähler und Rollen nicht verstellen', async () => {
        const game = open(FIVE, {}, 'b');
        expect(narrator()).toBeDisabled();
        expect(button(/^Ein Handy/)).toBeDisabled();
        for (const role of ROLES) { await add(role); await remove(role); }
        expect(game.patches).toEqual([]);
    });
});

describe('Ein Handy', () => {
    const open = (names = FIVE, sd: object = {}, uid?: string) =>
        renderEngine(WerwolfEngine, { names, uid, gameState: { phase: 'SETUP', settings: { mode: 'SINGLE' }, sd: { step: 'SETUP', ...sd } } });
    const start = () => button('Spiel starten');
    const suggest = () => tap(/^Vorschlag/);
    const sd = (game: ReturnType<typeof open>) => game.lobby().gameState.sd as Record<string, never>;
    const addGuest = (name: string) => userEvent.type(screen.getByPlaceholderText(/Name ohne Account/), `${name}{Enter}`);

    test('Start nennt der Reihe nach, was fehlt: Personen, Erzähler, Rollenzahl, Werwolf', async () => {
        open(FIVE.slice(0, 4), { roleCounts: {} });
        const blocked = (reason: RegExp) => {
            expect(start()).toBeDisabled();
            expect(screen.getByText(reason)).toBeInTheDocument();
        };
        blocked(/mindestens 5/);
        await addGuest('Gustav');              // Gäste zählen mit
        blocked(/Bestimme .*Erzähler/);
        await tap('Gustav');                   // auch ein Gast darf erzählen
        blocked(/genau 4 Rollen/);
        for (let i = 0; i < 4; i++) await add('Dorfbewohner');
        blocked(/Ohne Werwolf/);
        await remove('Dorfbewohner');
        await add('Werwolf');
        expect(start()).toBeEnabled();
        await add('Hexe');
        blocked(/genau 4 Rollen/);
    });

    test.each([
        [4, { WERWOLF: 1, SEHERIN: 1, DORFBEWOHNER: 2 }],
        [5, { WERWOLF: 1, SEHERIN: 1, HEXE: 1, DORFBEWOHNER: 2 }],
        [6, { WERWOLF: 1, SEHERIN: 1, HEXE: 1, AMOR: 1, DORFBEWOHNER: 2 }],
        [7, { WERWOLF: 1, SEHERIN: 1, HEXE: 1, AMOR: 1, JAEGER: 1, DORFBEWOHNER: 2 }],
        [8, { WERWOLF: 2, SEHERIN: 1, HEXE: 1, AMOR: 1, JAEGER: 1, KLEINES_MAEDCHEN: 1, DORFBEWOHNER: 1 }],
        [12, { WERWOLF: 3, SEHERIN: 1, HEXE: 1, AMOR: 1, JAEGER: 1, KLEINES_MAEDCHEN: 1, DORFBEWOHNER: 4 }],
    ])('Rollenvorschlag für %i Mitspieler ohne Erzähler ist sofort spielbar', async (n: number, expected: object) => {
        const names = Array.from({ length: n + 1 }, (_, i) => `${'abcdefghijklm'[i]}-Person`);
        const game = open(names, { narratorKey: 'a', roleCounts: { WERWOLF: 1 } });
        await suggest();
        expect(start()).toBeEnabled();
        await userEvent.click(start());
        const count = (role: string) => rolesOf(sd(game).game as Game).filter((r) => r === role).length;
        expect(Object.fromEntries(Object.keys(expected).map((role) => [role, count(role)]))).toEqual(expected);
    });

    test('geänderte Rollen bleiben, wenn jemand dazukommt oder geht, der Start wartet dann auf die Anpassung', async () => {
        const roleCounts = { WERWOLF: 1, SEHERIN: 1, HEXE: 1, DORFBEWOHNER: 1 };
        const game = open(FIVE, { narratorKey: 'a', roleCounts });
        await addGuest('Gustav');
        expect(start()).toBeDisabled();
        await userEvent.click(button('Gustav spielt nicht mit'));
        expect(start()).toBeEnabled();
        expect(sd(game).roleCounts).toMatchObject(roleCounts);
    });

    test('wird der Erzähler herausgenommen, muss ein neuer bestimmt werden', async () => {
        const game = open([...FIVE, 'Fina'], { narratorKey: 'f' });
        expect(start()).toBeEnabled();
        await userEvent.click(button('Fina spielt nicht mit'));
        expect(game.last()).toMatchObject({ 'gameState.sd.narratorKey': null });
        expect(start()).toBeDisabled();
        expect(screen.getByText(/Bestimme .*Erzähler/)).toBeInTheDocument();
    });

    test('Sonderregeln: abschaltbar, und sie gelten für die Partie', async () => {
        const game = open(FIVE, { narratorKey: 'd', roleCounts: { WERWOLF: 1, HEXE: 1, AMOR: 1, SEHERIN: 1 } });
        await tap(/^Hexe darf sich selbst heilen/);
        expect(game.last()).toEqual({ 'gameState.sd.rules': OFF });
        await userEvent.click(start());
        expect(sd(game).rules).toEqual(OFF);
    });

    test('Start schreibt Liste, Erzähler und Rollen, das Handy geht an die erste Person mit Rolle', async () => {
        const game = open(FIVE, { narratorKey: 'a', roleCounts: { WERWOLF: 1, HEXE: 1, SEHERIN: 1, JAEGER: 1 } });
        await userEvent.click(start());
        expect(game.lobby().gameState).toMatchObject({
            phase: 'SINGLE_RUNNING',
            sd: { step: 'REVEAL', narratorKey: 'a', revealIndex: 0, revealStage: 'HANDOFF', roster: FIVE.map((name) => ({ name })) },
        });
        const play = sd(game).game as Game;
        expect(Object.keys(play.playerState).sort()).toEqual(['b', 'c', 'd', 'e']);
        expect(rolesOf(play)).toEqual(['HEXE', 'JAEGER', 'SEHERIN', 'WERWOLF']);
        expect(button('Ich bin Ben')).toBeInTheDocument();
    });

    test('Mitspieler sehen die Einstellungen live, nach dem Start weder Einstellungen noch Rollen', () => {
        const game = open(FIVE, {}, 'b');
        game.receive({ 'gameState.sd.narratorKey': 'a', 'gameState.sd.roleCounts': { WERWOLF: 1, DORFBEWOHNER: 2 } });
        expect(step('Werwolf', true)).toBeInTheDocument();
        const playerState = { b: { role: 'WERWOLF', alive: true } };
        game.receive({ 'gameState.phase': 'SINGLE_RUNNING', 'gameState.sd.step': 'REVEAL', 'gameState.sd.game': { playerState } });
        expect(screen.queryByRole('button', { name: /starten|Ich bin/ })).not.toBeInTheDocument();
    });
});

test('Moduswechsel: jeder Modus hat eigene Rollen und eigenen Erzähler, beide bleiben beim Hin und Zurück erhalten', async () => {
    const game = renderEngine(WerwolfEngine, { names: FIVE, gameState: createInitialGameState('WERWOLF') });
    await tap('Cem');
    await add('Hexe');
    await remove('Seherin');
    await tap(/^Ein Handy/);
    expect(game.last()).toEqual({ 'gameState.settings.mode': 'SINGLE', 'gameState.sd.step': 'SETUP' });
    expect(screen.getByText(/Bestimme .*Erzähler/)).toBeInTheDocument();
    await tap('Ben');
    await tap(/^Jeder sein Handy/);
    expect(game.lobby().gameState).toMatchObject({ phase: 'SETUP', settings: { mode: 'MULTI' }, setupNarratorId: 'c', setupRoleCounts: { HEXE: 1, SEHERIN: 0 } });
    expect(narrator()).toHaveTextContent('Cem');
    await tap(/^Ein Handy/);
    expect(button('Spiel starten')).toBeEnabled();
    expect(game.lobby().gameState.sd).toMatchObject({ narratorKey: 'b' });
});

describe('Startsperren in „Jeder sein Handy“', () => {
    const open = (names: string[], setupRoleCounts: object, uid?: string) =>
        renderEngine(WerwolfEngine, { names, uid, gameState: { ...createInitialGameState('WERWOLF'), setupRoleCounts } });
    const start = () => button('Spiel starten');

    test('zu viert geht es nicht los, auch wenn die Rollen passen', () => {
        open(FIVE.slice(0, 4), { WERWOLF: 1, DORFBEWOHNER: 2 });
        expect(start()).toBeDisabled();
        expect(document.body).toHaveTextContent(/mindestens 5 Personen/);
    });

    test('ohne Werwolf geht es nicht los', async () => {
        open(FIVE, { DORFBEWOHNER: 4 });
        expect(start()).toBeDisabled();
        expect(document.body).toHaveTextContent(/Ohne Werwolf/);
        await remove('Dorfbewohner');
        await add('Werwolf');
        expect(start()).toBeEnabled();
    });
});

test.each(['MULTI', 'SINGLE'])('%s: Mitspieler können auch per Tastatur nicht starten', async (mode) => {
    const gameState = createInitialGameState('WERWOLF');
    const roles = { WERWOLF: 1, DORFBEWOHNER: 2, SEHERIN: 1 };
    const roster = FIVE.map((n) => ({ key: n, name: n, userId: n[0].toLowerCase() }));
    const game = renderEngine(WerwolfEngine, {
        names: FIVE, uid: 'b',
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

    test('Rollen folgen der Spielerzahl, bis der Host sie ändert, und nach „Vorschlag“ wieder', async () => {
        const total = () => screen.getByRole('group', { name: /^Rollen/ });
        const game = open([...FIVE, 'Fina']);
        expect(total()).toHaveTextContent('5 / 5');
        expect(button('Spiel starten')).toBeEnabled();
        expect(screen.queryByRole('button', { name: /^Vorschlag/ })).not.toBeInTheDocument();
        await add('Dorfbewohner');
        expect(saved(game)).toMatchObject({ WERWOLF: 1, SEHERIN: 1, HEXE: 1, DORFBEWOHNER: 3 });
        expect(total()).toHaveTextContent('6 / 5');
        await tap('Vorschlag für 5 Mitspieler');
        expect(total()).toHaveTextContent('5 / 5');
        if (mode === 'MULTI') {   // auf einem Handy hängt es an der Liste, nicht an der Lobby
            game.setPlayers([...FIVE, 'Fina', 'Gina']);
            expect(total()).toHaveTextContent('6 / 6');
        }
    });

    test('jede Rolle hat ein i mit kurzer Erklärung, das auch Mitspieler öffnen können', () => {
        renderEngine(WerwolfEngine, { names: FIVE, uid: 'b', gameState: { phase: 'SETUP', settings: { mode }, sd: { step: 'SETUP' } } });
        for (const { name, short } of Object.values(WERWOLF_ROLES)) {
            const summary = screen.getByLabelText(`Was macht die Rolle ${name}?`);
            expect(summary.tagName).toBe('SUMMARY');   // im Gegensatz zu Knöpfen nicht gesperrt
            expect(summary.closest('details')).toHaveTextContent(short);
        }
    });

    test('Leibwächter und Dorfältester sind nur empfohlen: wählbar in jeder Runde, nie von selbst dabei', async () => {
        const game = open(Array.from({ length: 13 }, (_, i) => `${'abcdefghijklm'[i]}-Person`));
        const row = (role: string) => screen.getByText(role, { selector: 'span' }).closest('li')!;
        expect(row('Leibwächter')).toHaveTextContent('Empfohlen ab 9 Mitspielern');
        expect(row('Dorfältester')).toHaveTextContent('Empfohlen ab 11 Mitspielern');
        for (const role of ['Leibwächter', 'Dorfältester', 'Dorfdepp', 'Rabe', 'Günstling', 'Gerber']) expect(step(role, false)).toBeDisabled();
        game.setPlayers(FIVE);
        await add('Leibwächter');
        expect(saved(game)).toMatchObject({ LEIBWAECHTER: 1 });
    });

    test('Abstimmung: in echt ist Standard, am Handy geht nur, wenn jeder ein Handy hat', async () => {
        const game = open(FIVE);
        const choice = screen.queryByRole('group', { name: 'Abstimmung' });
        if (mode === 'SINGLE') return expect(choice).not.toBeInTheDocument();
        expect(within(choice!).getByRole('button', { pressed: true })).toHaveTextContent('In echt');
        await tap('Am Handy');
        expect(game.last()).toEqual({ 'gameState.setupRules': { witchSelfHeal: true, phoneVote: true } });
    });

    test('Die beiden neuen Sonderregeln sind aus, bis der Host sie einschaltet, das i erklärt die Rolle dann passend', async () => {
        open(FIVE);
        const info = (role: string) => screen.getByLabelText(`Was macht die Rolle ${role}?`).closest('details');
        for (const name of ['Hexe darf nur einen Trank pro Nacht nehmen', 'Seherin sieht die genaue Rolle']) expect(button(name)).toHaveAttribute('aria-pressed', 'false');
        expect(info('Seherin')).toHaveTextContent(/Daumen hoch/);
        await tap('Seherin sieht die genaue Rolle');
        await tap('Hexe darf nur einen Trank pro Nacht nehmen');
        expect(info('Seherin')).toHaveTextContent(/genaue Rolle/);
        expect(info('Seherin')).not.toHaveTextContent(/Daumen/);
        expect(info('Hexe')).toHaveTextContent(/nur einen Trank pro Nacht/);
    });

    test('Sonderregeln werden im eigenen Modus gespeichert', async () => {
        const game = open(FIVE);
        await tap(/^Hexe darf sich selbst heilen/);
        const rules = OFF;
        expect(game.last()).toEqual(mode === 'MULTI' ? { 'gameState.setupRules': rules } : { 'gameState.sd.rules': rules });
    });

    test('Sonderrollen gibt es höchstens einmal, Werwölfe und Dorfbewohner mehrmals', async () => {
        open(FIVE, { WERWOLF: 1, DORFBEWOHNER: 1 });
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
        const game = open(FIVE, { WERWOLF: 1, HEXE: 3 });
        expect(step('Hexe', true)).toBeDisabled();
        await userEvent.click(button('Spiel starten'));
        const { game: multi, sd } = game.lobby().gameState as { game?: Game; sd?: { game: Game } };
        expect(rolesOf(multi ?? sd!.game)).toEqual(['DORFBEWOHNER', 'DORFBEWOHNER', 'HEXE', 'WERWOLF']);
    });

    test('zu viele Werwölfe: gesperrt mit Grund', () => {
        open([...FIVE, 'Fina'], { WERWOLF: 2, DORFBEWOHNER: 3 });
        expect(button('Spiel starten')).toBeDisabled();
        expect(screen.getByText(/Zu viele Werwölfe/)).toBeInTheDocument();
    });

    test('ein Tipp auf den schon gewählten Modus ändert nichts', async () => {
        const game = open(FIVE);
        const current = button(mode === 'MULTI' ? 'Jeder sein Handy' : 'Ein Handy');
        expect(current).toHaveAttribute('aria-pressed', 'true');
        await userEvent.click(current);
        expect(game.patches).toEqual([]);
    });
});

test('Ein Handy: „Weitere Regeln“ bleiben beim Mitspieler offen, wenn der Host Liste, Erzähler oder Rollen ändert', () => {
    const game = renderEngine(WerwolfEngine, { names: FIVE, uid: 'b', gameState: { phase: 'SETUP', settings: { mode: 'SINGLE' }, sd: { step: 'SETUP' } } });
    const rules = () => screen.getByText('Weitere Regeln').closest('details');
    const before = rules();   // neu aufgebaut wäre es wieder zu
    game.receive({
        'gameState.sd.roster': [{ key: 'guest-1', name: 'Oma', userId: null }],
        'gameState.sd.narratorKey': 'guest-1',
        'gameState.sd.roleCounts': { WERWOLF: 2 },
        'gameState.sd.rules': { witchSelfHeal: false },
    });
    expect(narrator()).toHaveTextContent('Oma');
    expect(screen.getByText('Werwolf', { selector: 'span' }).closest('li')).toHaveTextContent('2');
    expect(screen.getByRole('button', { name: 'Hexe darf sich selbst heilen', hidden: true })).toHaveAttribute('aria-pressed', 'false');
    expect(rules()).toBe(before);
});
