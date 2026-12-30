import { describe, expect, test } from 'vitest';
import { guideFor, levelsFor, moveNotes, roleOf, stepIndex, type GuideInput, type Role, type Stage } from './activityGuide';

const teams = { red: ['a', 'b'], blue: ['c', 'd'] };
const turn = { actor: 'a', team: 'red', open: false, watchers: ['c'], guesser: null };

describe('roleOf', () => {
    test('Team-Partie: Darsteller, Rater, Aufpasser, Pause, Zuschauer', () => {
        const role = (me: string) => roleOf({ me, turn, teams, three: false });
        expect(['a', 'b', 'c', 'd', 'x'].map(role)).toEqual(['actor', 'guesser', 'watcher', 'idle', 'spectator']);
    });
    test('Offene Runde: auch die Gegner raten, außer dem Aufpasser', () => {
        const role = (me: string) => roleOf({ me, turn: { ...turn, open: true }, teams, three: false });
        expect(['b', 'c', 'd'].map(role)).toEqual(['racer', 'watcher', 'racer']);
    });
    test('Zu dritt: mit Aufpasser rät einer allein, sonst beide um die Wette', () => {
        const solo = { red: ['a'], blue: ['b'], green: ['c'] };
        expect(roleOf({ me: 'b', turn: { ...turn, watchers: ['c'], guesser: 'b' }, teams: solo, three: true })).toBe('guesser');
        expect(roleOf({ me: 'b', turn: { ...turn, watchers: [], guesser: null }, teams: solo, three: true })).toBe('racer');
    });
});

const base: GuideInput = {
    stage: 'RUNNING', role: 'guesser', type: 'DRAW', open: false, three: false, actor: 'Anna', team: 'Team Rot',
    countdown: false, isHost: false, report: null, resultKind: null, finished: false, askWinner: false,
};
const guide = (over: Partial<GuideInput>) => guideFor({ ...base, ...over });

describe('guideFor', () => {
    test('jede Rolle bekommt in jedem Schritt eine Überschrift und einen Hinweis', () => {
        const stages: Stage[] = ['CHOOSE', 'READY', 'RUNNING', 'PAUSED', 'REVEAL'];
        const roles: Role[] = ['actor', 'guesser', 'racer', 'watcher', 'idle', 'spectator'];
        for (const stage of stages) for (const role of roles) for (const type of ['DRAW', 'MIME', 'EXPLAIN'] as const) {
            const g = guide({ stage, role, type });
            expect(g.title, `${stage}/${role}/${type}`).toMatch(/\S/);
            expect(g.hint, `${stage}/${role}/${type}`).toMatch(/\S/);
            expect(g.title + g.hint).not.toContain('undefined');
        }
    });
    test('der Rater erfährt, was er rufen soll', () => {
        expect(guide({}).title).toBe('Ruf laut, was Anna zeichnet');
        expect(guide({ type: 'MIME' }).title).toBe('Ruf laut, was Anna vorspielt');
        expect(guide({ type: 'EXPLAIN' }).title).toBe('Ruf laut, was Anna erklärt');
    });
    test('Aufpasser werden immer daran erinnert, nicht mitzuraten', () => {
        for (const stage of ['CHOOSE', 'READY', 'RUNNING'] as const) expect(guide({ stage, role: 'watcher' }).hint).toMatch(/[Rr]ate nicht mit/);
    });
    test('während des Countdowns soll noch niemand raten', () => {
        expect(guide({ countdown: true }).title).toBe('Gleich geht es los');
        expect(guide({ countdown: true, role: 'actor' }).title).toBe('Gleich siehst du deinen Begriff');
    });
    test('eine Meldung fragt den Darsteller, die anderen warten', () => {
        const report = { by: 'Cem', status: 'OPEN' };
        expect(guide({ stage: 'PAUSED', role: 'actor', report }).title).toBe('Cem meldet einen Regelverstoß. Stimmt das?');
        expect(guide({ stage: 'PAUSED', report }).title).toBe('Kurze Pause: Anna klärt eine Meldung');
        expect(guide({ stage: 'PAUSED' }).title).toBe('Der Host hat pausiert');
    });
    test('die Auflösung nennt das Ergebnis und wer weiterklickt', () => {
        expect(guide({ stage: 'REVEAL', resultKind: 'erraten' })).toEqual({ title: 'Erraten!', hint: 'Gleich startet der Host den nächsten Zug.' });
        expect(guide({ stage: 'REVEAL', resultKind: 'zeit', isHost: true }).hint).toContain('„Nächster Zug“');
        expect(guide({ stage: 'REVEAL', resultKind: 'erraten', isHost: true, finished: true }).hint).toContain('„Zum Endergebnis“');
    });
    test('der Darsteller erfährt, welchen Knopf er drückt', () => {
        expect(guide({ role: 'actor' }).hint).toContain('„Erraten“');
        expect(guide({ role: 'actor', open: true, askWinner: true }).hint).toContain('wer es war');
    });
    test('zu dritt gibt es kein „dein Team“', () => {
        for (const stage of ['CHOOSE', 'READY', 'RUNNING'] as const) {
            const g = guide({ stage, role: 'actor', three: true });
            expect(g.title + g.hint).not.toMatch(/[Dd]ein Team/);
        }
    });
});

test('stepIndex: Pause gehört zum laufenden Schritt', () => {
    expect((['CHOOSE', 'READY', 'RUNNING', 'PAUSED', 'REVEAL'] as const).map(stepIndex)).toEqual([0, 1, 2, 2, 3]);
});

describe('levelsFor', () => {
    test('drei verschiedene Stufen mit der Zahl der Felder', () => {
        const levels = levelsFor('MIME', false);
        expect(levels.map((l) => [l.level, l.name, l.fields])).toEqual([[3, 'Leicht', '3 Felder'], [4, 'Mittel', '4 Felder'], [5, 'Schwer', '5 Felder']]);
        expect(new Set(levels.map((l) => l.text)).size).toBe(3);
    });
    test('in offenen Runden zählen feste Felder, nicht die Stufe', () => {
        expect(levelsFor('DRAW', true).every((l) => l.fields === null)).toBe(true);
    });
});

describe('moveNotes', () => {
    const info = { three: false, open: false, team: 'red', difficulty: 4, watcherTeams: [] };
    test('normaler Zug: Team rückt um die Stufe vor', () => {
        expect(moveNotes(info, { kind: 'erraten' }, { red: 2, blue: 9 }, { red: 6, blue: 9 }, 49))
            .toEqual([{ team: 'red', delta: 4, reason: 'Begriff erraten, Stufe 4' }]);
    });
    test('wer auf dem Feld stand, muss eins zurück', () => {
        expect(moveNotes(info, { kind: 'erraten' }, { red: 2, blue: 6 }, { red: 6, blue: 5 }, 49))
            .toEqual([{ team: 'red', delta: 4, reason: 'Begriff erraten, Stufe 4' }, { team: 'blue', delta: -1, reason: 'Feld besetzt, eins zurück' }]);
    });
    test('offene Runde: fremdes Team schneller, Darsteller-Team bekommt trotzdem Felder', () => {
        expect(moveNotes({ ...info, open: true }, { kind: 'erraten', winner: 'blue' }, { red: 0, blue: 0 }, { red: 2, blue: 4 }, 49))
            .toEqual([{ team: 'red', delta: 2, reason: 'gut dargestellt' }, { team: 'blue', delta: 4, reason: 'zuerst erraten' }]);
    });
    test('zu dritt: Aufpasser bekommt bei Zeitablauf ein Feld', () => {
        expect(moveNotes({ ...info, three: true, watcherTeams: ['blue'] }, { kind: 'zeit' }, { red: 0, blue: 0 }, { red: 0, blue: 1 }, 33))
            .toEqual([{ team: 'blue', delta: 1, reason: 'aufgepasst' }]);
    });
    test('niemand bewegt sich: leere Liste', () => {
        expect(moveNotes(info, { kind: 'zeit' }, { red: 2 }, { red: 2 }, 49)).toEqual([]);
    });
});
