import { describe, expect, test } from 'vitest';
import { announced, capRoles, chooseVictim, correct, currentStep, hunterShot, newGame, nextStep, poison, setupBlock, visibleDead, vote, type Game, type Role, type Rules } from './werwolfLogic';

const RULES: Rules = { witchSelfHeal: true, amorFirstNightOnly: true };
const start = (roles: Record<string, Role>): Game =>
    newGame(Object.fromEntries(Object.entries(roles).map(([k, role]) => [k, { role, alive: true, inLove: false, deathReason: null }])));
/** Tag 1, das Dorf stimmt ab. */
const day = (roles: Record<string, Role>): Game => ({ ...start(roles), isDay: true, stepIndex: 1 });
const alive = (g: Game) => Object.keys(g.playerState).filter((k) => g.playerState[k].alive);

const VILLAGE: Record<string, Role> = { wolf: 'WERWOLF', seer: 'SEHERIN', witch: 'HEXE', amor: 'AMOR', hunter: 'JAEGER', v1: 'DORFBEWOHNER', v2: 'DORFBEWOHNER' };

test('Nacht 1 führt der Reihe nach durch alle Rollen, Nacht 2 ohne Amor und ohne Tote', () => {
    let g = start(VILLAGE);
    const steps = [];
    while (!g.isDay) { steps.push(currentStep(g, RULES)); g = nextStep(g, RULES); }
    expect(steps).toEqual(['AMOR', 'LOVERS_MEET', 'SEHERIN', 'WERWOLF', 'HEXE']);
    g = vote(announced(g), 'seer');
    expect(g).toMatchObject({ dayNumber: 1, isDay: true, news: true });   // erst die Ansage, dann die Nacht
    g = announced(g);
    expect(g).toMatchObject({ dayNumber: 2, isDay: false, news: false });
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

test('Start gesperrt, wenn den Wölfen ein einziges Opfer zum Sieg reicht', () => {
    const block = (wolves: number, others: number) =>
        setupBlock({ people: wolves + others + 1, hasNarrator: true, roleCounts: { WERWOLF: wolves, DORFBEWOHNER: others } });
    expect(block(1, 2)).toMatch(/mindestens 5 Personen/);
    expect(block(1, 3)).toBeNull();
    expect(block(2, 3)).toMatch(/Zu viele Werwölfe/);
    expect(block(2, 4)).toBeNull();
    expect(block(4, 0)).toMatch(/Zu viele Werwölfe/);
});

describe('Jäger', () => {
    test('sein Schuss kommt vor der Siegprüfung und kann das Ergebnis drehen', () => {
        const g = vote(start({ wolf: 'WERWOLF', hunter: 'JAEGER', v1: 'DORFBEWOHNER' }), 'hunter');
        expect(g).toMatchObject({ pendingHunter: 'hunter', winner: null });
        expect(hunterShot(g, 'wolf')).toMatchObject({ pendingHunter: null, winner: 'DORF' });
        expect(hunterShot(g, null)).toMatchObject({ winner: 'WERWOLFE' });
    });
    test('stirbt er nachts, kommt erst die Ansage am Morgen, dann der Schuss, dann dessen Opfer, dann die Abstimmung', () => {
        let g = nextStep({ ...start(VILLAGE), stepIndex: 4, wolfVictim: 'hunter' }, RULES);
        expect(g).toMatchObject({ isDay: true, news: true, pendingHunter: 'hunter', recentDeaths: [{ key: 'hunter' }] });
        g = announced(g);
        expect(g).toMatchObject({ news: false, pendingHunter: 'hunter' });
        g = hunterShot(g, 'v1');
        expect(g).toMatchObject({ news: true, pendingHunter: null, recentDeaths: [{ key: 'v1', reason: 'Jäger' }] });
        g = announced(g);
        expect(g).toMatchObject({ news: false, isDay: true, dayNumber: 1 });
        expect(currentStep(g, RULES)).toBe('DAY_VOTE');
    });
    test('schießt er auf niemanden, geht es ohne Ansage weiter', () => {
        const g = hunterShot(announced(vote(day(VILLAGE), 'hunter')), null);
        expect(g).toMatchObject({ news: false, isDay: false, dayNumber: 2 });
    });
});

test('wer noch nicht angesagt ist, gilt auf den Handys als lebendig', () => {
    const g = nextStep({ ...start(VILLAGE), stepIndex: 4, wolfVictim: 'v1' }, RULES);
    expect(visibleDead(g, 'v1')).toBe(false);
    expect(visibleDead(announced(g), 'v1')).toBe(true);
    expect(visibleDead(g, 'v2')).toBe(false);
});

test('steht der Sieger fest, bleibt das Spiel nach der Ansage stehen, bis der Erzähler beendet', () => {
    const g = announced(vote(day(VILLAGE), 'wolf'));
    expect(g).toMatchObject({ winner: 'DORF', news: false, dayNumber: 1 });
    expect(g.over).toBeFalsy();
});

test('Korrektur setzt den Zustand direkt, ohne Jäger-Schuss, prüft aber den Sieg', () => {
    const g = start({ wolf: 'WERWOLF', hunter: 'JAEGER', v1: 'DORFBEWOHNER', v2: 'DORFBEWOHNER' });
    expect(correct(g, 'hunter', { alive: false })).toMatchObject({ pendingHunter: null, winner: null });
    expect(correct(g, 'wolf', { alive: false }).winner).toBe('DORF');
});
