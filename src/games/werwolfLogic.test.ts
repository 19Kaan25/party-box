import { describe, expect, test } from 'vitest';
import {
    announced, attacked, capRoles, checkWinner, chooseLovers, chooseVictim, closeBallot, correct, currentStep, guard, heal, hunterShot, markByRaven,
    newGame, nextStep, openBallot, pointsFor, poison, setupBlock, tally, visibleDead, vote, voters,
    type Game, type Role, type Rules,
} from './werwolfLogic';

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

describe('neue Rollen', () => {
    const v = 'DORFBEWOHNER';
    /** Schritte überspringen bis zu `step`. */
    const until = (g: Game, step: string) => {
        for (let i = 0; i < 10 && currentStep(g, RULES) !== step; i++) g = nextStep(g, RULES);
        expect(currentStep(g, RULES)).toBe(step);
        return g;
    };
    /** Vom Morgen ohne Tote bis in die nächste Nacht. */
    const nextNight = (g: Game) => vote(announced(g), null);

    test('Reihenfolge in Nacht 1, der Günstling ist danach nicht mehr dran', () => {
        let g = start({ w: 'WERWOLF', g: 'GUENSTLING', l: 'LEIBWAECHTER', s: 'SEHERIN', h: 'HEXE', r: 'RABE', a: 'AMOR', v1: v, v2: v });
        const night = () => { const steps = []; while (!g.isDay) { steps.push(currentStep(g, RULES)); g = nextStep(g, RULES); } return steps; };
        expect(night()).toEqual(['AMOR', 'LOVERS_MEET', 'GUENSTLING', 'LEIBWAECHTER', 'SEHERIN', 'WERWOLF', 'HEXE', 'RABE']);
        g = nextNight(g);
        expect(night()).toEqual(['LEIBWAECHTER', 'SEHERIN', 'WERWOLF', 'HEXE', 'RABE']);
    });

    describe('Leibwächter', () => {
        const roles: Record<string, Role> = { w: 'WERWOLF', l: 'LEIBWAECHTER', h: 'HEXE', v1: v, v2: v };
        test('schützt vor den Wölfen, die Hexe sieht dann kein Opfer', () => {
            const g = chooseVictim(guard(start(roles), 'v1', RULES), 'v1', RULES);
            expect(currentStep(g, RULES)).toBe('HEXE');
            expect(attacked(g)).toBeNull();
            expect(nextStep(g, RULES)).toMatchObject({ recentDeaths: [], saved: { key: 'v1', by: 'LEIBWAECHTER' }, lastGuarded: 'v1', guarded: null });
        });
        test('schützt nicht vor Gift', () => {
            const g = chooseVictim(guard(start(roles), 'v1', RULES), 'v2', RULES);
            expect(nextStep(poison(heal(g), 'v1'), RULES).recentDeaths).toEqual([{ key: 'v1', reason: 'Hexe' }]);
        });
        test('merkt sich den letzten Schutz nur für eine Nacht', () => {
            let g = nextNight(until(guard(start(roles), 'v1', RULES), 'DAY_DEATHS'));
            expect(g.lastGuarded).toBe('v1');
            g = nextNight(until(guard(g, null, RULES), 'DAY_DEATHS'));
            expect(g.lastGuarded).toBeNull();
        });
    });

    describe('Dorfältester', () => {
        const roles: Record<string, Role> = { w: 'WERWOLF', o: 'DORFAELTESTER', v1: v, v2: v, v3: v };
        test('überlebt den ersten Angriff, den zweiten nicht', () => {
            let g = chooseVictim(start(roles), 'o', RULES);
            expect(g).toMatchObject({ recentDeaths: [], saved: { key: 'o', by: 'DORFAELTESTER' } });
            g = chooseVictim(nextNight(g), 'o', RULES);
            expect(g).toMatchObject({ recentDeaths: [{ key: 'o', reason: 'Wolf' }], saved: null });
        });
        test('Rettung durch die Hexe verbraucht das zweite Leben nicht', () => {
            const g = nextStep(heal(chooseVictim(start({ ...roles, h: 'HEXE' }), 'o', RULES)), RULES);
            expect(g).toMatchObject({ recentDeaths: [], saved: { by: 'HEXE' }, elderHit: false });
        });
        test('hängen kann man ihn sofort', () => {
            expect(vote(day(roles), 'o').recentDeaths).toEqual([{ key: 'o', reason: 'Voting' }]);
        });
    });

    describe('Dorfdepp', () => {
        const roles: Record<string, Role> = { w: 'WERWOLF', d: 'DORFDEPP', v1: v, v2: v };
        test('überlebt das Hängen einmal, verliert die Stimme und stirbt beim zweiten Mal', () => {
            let g = vote(day(roles), 'd');
            expect(g).toMatchObject({ news: true, spared: 'd', recentDeaths: [], winner: null, playerState: { d: { alive: true, noVote: true } } });
            g = announced(g);
            expect(g).toMatchObject({ isDay: false, dayNumber: 2, spared: null });
            expect(vote({ ...g, isDay: true, stepIndex: 1 }, 'd').recentDeaths).toEqual([{ key: 'd', reason: 'Voting' }]);
        });
        test('gegen die Wölfe hilft das nicht', () => {
            expect(alive(chooseVictim(start(roles), 'd', RULES))).not.toContain('d');
        });
    });

    test('Rabe: Die Markierung gilt am nächsten Tag und ist in der Nacht danach weg', () => {
        let g = until(start({ w: 'WERWOLF', r: 'RABE', v1: v, v2: v }), 'RABE');
        g = markByRaven(g, 'v1', RULES);
        expect(g).toMatchObject({ isDay: true, raven: 'v1' });
        expect(nextNight(g).raven).toBeNull();
    });

    test('Günstling: zählt nicht als Wolf, gewinnt aber mit ihnen und nicht mit dem Dorf', () => {
        const { playerState } = start({ w: 'WERWOLF', g: 'GUENSTLING', v1: v, v2: v });
        expect(checkWinner(playerState)).toBeNull();
        expect(vote(day({ w: 'WERWOLF', g: 'GUENSTLING', v1: v }), 'w').winner).toBe('DORF');
        expect(['WERWOLFE', 'DORF'].map((w) => pointsFor(playerState.g, w as 'DORF'))).toEqual([5, 0]);
    });

    describe('Gerber', () => {
        const roles: Record<string, Role> = { w: 'WERWOLF', g: 'GERBER', j: 'JAEGER', v1: v, v2: v };
        test('gewinnt allein, wenn das Dorf ihn hängt', () => {
            const g = vote(day(roles), 'g');
            expect(g).toMatchObject({ winner: 'GERBER', news: true, recentDeaths: [{ key: 'g' }] });
            expect(Object.keys(roles).map((k) => pointsFor(g.playerState[k], 'GERBER'))).toEqual([0, 8, 0, 0, 0]);
            expect(pointsFor(g.playerState.g, 'DORF')).toBe(0);
        });
        test('nachts gefressen gewinnt er nicht', () => {
            expect(chooseVictim(start(roles), 'g', RULES).winner).toBeNull();
        });
        test('sein Liebespartner stirbt mit, auch als Jäger ohne Schuss, denn das Spiel ist vorbei', () => {
            const paired = chooseLovers(start({ ...roles, a: 'AMOR' }), ['g', 'j'], RULES);
            const g = vote({ ...paired, isDay: true, stepIndex: 1 }, 'g');
            expect(g).toMatchObject({ winner: 'GERBER', pendingHunter: null });
            expect(g.recentDeaths.map((d) => d.key)).toEqual(['g', 'j']);
        });
    });
});

describe('Abstimmung am Handy', () => {
    const v = 'DORFBEWOHNER';
    const base = day({ w: 'WERWOLF', a: v, b: v, c: v, d: 'DORFDEPP' });
    /** Stimmen, wie die Handys sie schreiben. */
    const cast = (g: Game, choices: Record<string, string | null>) =>
        Object.fromEntries(Object.entries(choices).map(([k, key]) => [k, { ballot: g.ballot!.id, key }]));
    const run = (g: Game, choices: Record<string, string | null>) => closeBallot(g, cast(g, choices));

    test('die meisten Stimmen gewinnen, Enthaltungen zählen nicht', () => {
        const g = run(openBallot(base), { w: 'a', a: 'w', b: 'w', c: null });
        expect(tally(g)).toEqual({ counts: [{ key: 'w', votes: 2 }, { key: 'a', votes: 1 }], top: ['w'] });
    });

    test('Tote, der aufgedeckte Dorfdepp und Stimmen für Tote zählen nicht', () => {
        const g = structuredClone(base);
        g.playerState.c.alive = false;
        g.playerState.d.noVote = true;
        expect(voters(g)).toEqual(['w', 'a', 'b']);
        expect(tally(run(openBallot(g), { a: 'c', c: 'a', d: 'a', b: 'w' })).counts).toEqual([{ key: 'w', votes: 1 }]);
    });

    test('Stimmen aus einer früheren Abstimmung gelten nicht', () => {
        const first = openBallot(base);
        const old = cast(first, { a: 'w', b: 'w' });
        const second = openBallot(closeBallot(first, old), ['w', 'a']);
        expect(tally(closeBallot(second, old)).counts).toEqual([]);
        expect(tally(run(second, { a: 'w', b: 'c' })).counts).toEqual([{ key: 'w', votes: 1 }]);   // c steht nicht zur Stichwahl
    });

    test('Gleichstand: mehrere vorn', () => {
        expect(tally(run(openBallot(base), { a: 'w', w: 'a' })).top).toEqual(['w', 'a']);
    });

    test('der Rabe gibt zwei Stimmen dazu, in der Stichwahl nicht noch einmal', () => {
        const g = { ...base, raven: 'c' };
        const first = run(openBallot(g), { a: 'w', b: 'w' });
        expect(tally(first)).toEqual({ counts: [{ key: 'w', votes: 2 }, { key: 'c', votes: 2 }], top: ['w', 'c'] });
        expect(tally(run(openBallot(first, ['w', 'c']), { a: 'w' })).top).toEqual(['w']);
    });

    test('stimmt niemand für jemanden, hängt auch mit Raben niemand', () => {
        expect(tally(run(openBallot({ ...base, raven: 'c' }), { a: null })).top).toEqual([]);
    });

    test('in der nächsten Nacht ist die Abstimmung weg', () => {
        expect(vote(run(openBallot(base), {}), null).ballot).toBeNull();
        expect(announced(vote(run(openBallot(base), { a: 'b' }), 'b')).ballot).toBeNull();
    });
});
