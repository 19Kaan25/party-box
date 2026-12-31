import { describe, expect, test } from 'vitest';
import { capRoles, chooseVictim, correct, currentStep, hunterShot, newGame, nextStep, poison, setupBlock, vote, type Game, type Role, type Rules } from './werwolfLogic';

const RULES: Rules = { witchSelfHeal: true, amorFirstNightOnly: true };
const start = (roles: Record<string, Role>): Game =>
    newGame(Object.fromEntries(Object.entries(roles).map(([k, role]) => [k, { role, alive: true, inLove: false, deathReason: null }])));
const alive = (g: Game) => Object.keys(g.playerState).filter((k) => g.playerState[k].alive);

const VILLAGE: Record<string, Role> = { wolf: 'WERWOLF', seer: 'SEHERIN', witch: 'HEXE', amor: 'AMOR', hunter: 'JAEGER', v1: 'DORFBEWOHNER', v2: 'DORFBEWOHNER' };

test('Nacht 1 führt der Reihe nach durch alle Rollen, Nacht 2 ohne Amor und ohne Tote', () => {
    let g = start(VILLAGE);
    const steps = [];
    while (!g.isDay) { steps.push(currentStep(g, RULES)); g = nextStep(g, RULES); }
    expect(steps).toEqual(['AMOR', 'LOVERS_MEET', 'SEHERIN', 'WERWOLF', 'HEXE']);
    g = vote(nextStep(g, RULES), 'seer');
    expect(g.dayNumber).toBe(2);
    expect(currentStep(g, RULES)).toBe('WERWOLF');
});

test('das Opfer der Wölfe stirbt erst am Morgen, geheilt gar nicht', () => {
    const chosen = chooseVictim(start(VILLAGE), 'v1', RULES);
    expect(alive(chosen)).toContain('v1');
    let g: Game = { ...start(VILLAGE), stepIndex: 4, wolfVictim: 'v1' };
    expect(nextStep(g, RULES)).toMatchObject({ isDay: true, recentDeaths: [{ key: 'v1', reason: 'Wolf' }] });
    g = { ...g, healed: true };
    expect(nextStep(g, RULES).recentDeaths).toEqual([]);
});

test('sind die Wölfe zuletzt dran, geht das Opfer nicht verloren', () => {
    const g = chooseVictim(start({ wolf: 'WERWOLF', a: 'DORFBEWOHNER', b: 'DORFBEWOHNER', c: 'DORFBEWOHNER' }), 'a', RULES);
    expect(g.isDay).toBe(true);
    expect(alive(g)).not.toContain('a');
});

test('Gift wirkt am Morgen und ist danach verbraucht', () => {
    const g = poison({ ...start(VILLAGE), stepIndex: 4 }, 'v2');
    expect(g.witchState.poisonUsed).toBe(true);
    expect(nextStep(g, RULES).recentDeaths).toEqual([{ key: 'v2', reason: 'Hexe' }]);
});

test('Liebespaar stirbt gemeinsam', () => {
    const g = start(VILLAGE);
    g.playerState.v1.inLove = true;
    g.playerState.v2.inLove = true;
    expect(vote(g, 'v1').recentDeaths).toEqual([{ key: 'v1', reason: 'Voting' }, { key: 'v2', reason: 'Liebeskummer' }]);
});

test('Sonderrollen gibt es höchstens einmal, überzählige werden zu Dorfbewohnern', () => {
    expect(capRoles({ WERWOLF: 3, HEXE: 2, JAEGER: 3, SEHERIN: 1, DORFBEWOHNER: 1 }))
        .toEqual({ WERWOLF: 3, HEXE: 1, JAEGER: 1, SEHERIN: 1, DORFBEWOHNER: 4 });
});

test('nur Werwölfe: gesperrt, eine Person im Dorf reicht', () => {
    const block = (roleCounts: Partial<Record<Role, number>>) => setupBlock({ people: 4, hasNarrator: true, roleCounts });
    expect(block({ WERWOLF: 3 })).toMatch(/Zu viele Werwölfe/);
    expect(block({ WERWOLF: 2, DORFBEWOHNER: 1 })).toMatch(/Zu viele Werwölfe/);
    expect(block({ WERWOLF: 1, KLEINES_MAEDCHEN: 2 })).toBeNull();
    const withPeople = (roleCounts: Partial<Record<Role, number>>, people: number) => setupBlock({ people, hasNarrator: true, roleCounts });
    expect(withPeople({ WERWOLF: 2, DORFBEWOHNER: 2 }, 5)).toMatch(/Zu viele Werwölfe/);
    expect(withPeople({ WERWOLF: 2, DORFBEWOHNER: 3 }, 6)).toBeNull();
});

describe('Jäger', () => {
    test('sein Schuss kommt vor der Siegprüfung und kann das Ergebnis drehen', () => {
        const g = vote(start({ wolf: 'WERWOLF', hunter: 'JAEGER', v1: 'DORFBEWOHNER' }), 'hunter');
        expect(g).toMatchObject({ pendingHunter: 'hunter', winner: null });
        expect(hunterShot(g, 'wolf')).toMatchObject({ pendingHunter: null, winner: 'DORF' });
        expect(hunterShot(g, null)).toMatchObject({ winner: 'WERWOLFE' });
    });
    test('die Todesliste enthält beide', () => {
        expect(hunterShot(vote(start(VILLAGE), 'hunter'), 'v1').recentDeaths.map((d) => d.key)).toEqual(['hunter', 'v1']);
    });
});

test('Korrektur setzt den Zustand direkt, ohne Jäger-Schuss, prüft aber den Sieg', () => {
    const g = start({ wolf: 'WERWOLF', hunter: 'JAEGER', v1: 'DORFBEWOHNER', v2: 'DORFBEWOHNER' });
    expect(correct(g, 'hunter', { alive: false })).toMatchObject({ pendingHunter: null, winner: null });
    expect(correct(g, 'wolf', { alive: false }).winner).toBe('DORF');
});
