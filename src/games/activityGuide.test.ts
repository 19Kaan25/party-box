import { describe, expect, test } from 'vitest';
import { adjustLabel, countToZero, fieldLabel, guideFor, levelsFor, moveNotes, roleOf, stayNote, stepIndex, type GuideInput, type Role, type Stage } from './activityGuide';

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
    countdown: false, grace: false, isHost: false, report: null, resultKind: null, finished: false, askWinner: false,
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
    test('eine Meldung fragt die zwei betroffenen Teams, alle anderen warten', () => {
        const report = { by: 'Cem', teams: 'Team Rot und Team Blau', decides: true, alone: false };
        expect(guide({ stage: 'PAUSED', report })).toEqual({ title: 'Cem meldet einen Regelverstoß', hint: 'Redet kurz darüber. Dann tippt jedes Team einmal.' });
        expect(guide({ stage: 'PAUSED', report: { ...report, decides: false } }))
            .toEqual({ title: 'Kurze Pause: Team Rot und Team Blau klären eine Meldung', hint: 'Die Zeit steht. Nur diese beiden entscheiden, damit es fair bleibt.' });
        expect(guide({ stage: 'PAUSED' }).title).toBe('Der Host hat pausiert');
    });
    test('ohne Schiedsrichter entscheidet der Darsteller allein', () => {
        const report = { by: 'Cem', teams: '', decides: true, alone: true };
        expect(guide({ stage: 'PAUSED', role: 'actor', report }).hint).toBe('Stimmt das? Die Zeit steht, bis du entschieden hast.');
        expect(guide({ stage: 'PAUSED', report: { ...report, decides: false } }).title).toBe('Kurze Pause: Anna klärt eine Meldung');
    });
    test('Zeit um: Wer prüft, wird gefragt, alle anderen hören auf zu raten', () => {
        for (const role of ['actor', 'watcher'] as const) expect(guide({ grace: true, role }).title).toBe('Zeit um! War es noch rechtzeitig?');
        for (const role of ['guesser', 'racer', 'idle', 'spectator'] as const) expect(guide({ grace: true, role }).title).toBe('Die Zeit ist um');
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
        const levels = levelsFor(false);
        expect(levels.map((l) => [l.level, l.name, l.fields])).toEqual([[3, 'Leicht', '3 Felder'], [4, 'Mittel', '4 Felder'], [5, 'Schwer', '5 Felder']]);
    });
    test('in offenen Runden zählen feste Felder, nicht die Stufe', () => {
        expect(levelsFor(true).every((l) => l.fields === null)).toBe(true);
    });
});

describe('moveNotes', () => {
    const info = { three: false, open: false, team: 'red', difficulty: 4, watcherTeams: [] as string[] };
    const name = (k: string) => ({ red: 'Team Rot', blue: 'Team Blau', green: 'Team Grün' })[k] || k;
    const notes = (i: Partial<typeof info>, result: { kind: string; winner?: string }, before: Record<string, number>, after: Record<string, number>) =>
        moveNotes({ ...info, ...i }, result, before, after, 49, name);
    test('normaler Zug: Team rückt um die Stufe vor', () => {
        expect(notes({}, { kind: 'erraten' }, { red: 2, blue: 9 }, { red: 6, blue: 9 }))
            .toEqual([{ team: 'red', delta: 4, reason: 'Begriff erraten, Stufe 4', pushed: false }]);
    });
    test('Kette: jeder erfährt, wer ihn warum zurückgeschoben hat, in der Reihenfolge des Schiebens', () => {
        expect(notes({}, { kind: 'erraten' }, { red: 2, blue: 5, green: 6 }, { red: 6, blue: 4, green: 5 })).toEqual([
            { team: 'red', delta: 4, reason: 'Begriff erraten, Stufe 4', pushed: false },
            { team: 'green', delta: -1, reason: 'Team Rot landet auf Feld 6 und schiebt Team Grün zurück auf Feld 5.', pushed: true },
            { team: 'blue', delta: -1, reason: 'Team Grün rutscht auf Feld 5 und schiebt Team Blau zurück auf Feld 4.', pushed: true },
        ]);
    });
    test('offene Runde: fremdes Team schneller, Darsteller-Team bekommt trotzdem Felder', () => {
        expect(notes({ open: true }, { kind: 'erraten', winner: 'blue' }, { red: 0, blue: 0 }, { red: 2, blue: 4 })).toEqual([
            { team: 'blue', delta: 4, reason: 'zuerst erraten', pushed: false }, { team: 'red', delta: 2, reason: 'gut dargestellt', pushed: false },
        ]);
    });
    test('offene Runde: erst vorgerückt, dann zurückgeschoben, beides steht da', () => {
        const [blue] = notes({ open: true }, { kind: 'erraten', winner: 'blue' }, { red: 4, blue: 2 }, { red: 6, blue: 5 });
        expect(blue).toEqual({ team: 'blue', delta: 3, reason: 'zuerst erraten. Team Rot landet auf Feld 6 und schiebt Team Blau zurück auf Feld 5.', pushed: false });
    });
    test('zu dritt: Aufpasser bekommt bei Zeitablauf ein Feld', () => {
        expect(notes({ three: true, watcherTeams: ['blue'] }, { kind: 'zeit' }, { red: 0, blue: 0 }, { red: 0, blue: 1 }))
            .toEqual([{ team: 'blue', delta: 1, reason: 'aufgepasst', pushed: false }]);
    });
    test('hat der Schiedsrichter Felder geändert, steht das da', () => {
        expect(notes({}, { kind: 'zeit' }, { red: 2, blue: 6 }, { red: 2, blue: 8 })).toEqual([{ team: 'blue', delta: 2, reason: 'vom Schiedsrichter geändert', pushed: false }]);
    });
    test('niemand bewegt sich: leere Liste', () => {
        expect(notes({}, { kind: 'zeit' }, { red: 2 }, { red: 2 })).toEqual([]);
    });
});

test('stayNote: warum niemand vorrückt und wo das Team stehen bleibt', () => {
    expect(stayNote('zeit', 6)).toEqual({ why: 'Begriff wurde nicht erraten.', where: 'bleibt auf Feld 6.' });
    expect(stayNote('aufgegeben', 0)).toEqual({ why: 'Begriff wurde nicht erraten.', where: 'bleibt auf dem Startfeld.' });
    expect(stayNote('regelverstoss', 6).why).toBe('Regelverstoß, der Begriff zählt nicht.');
    expect(stayNote('abgebrochen', 6).why).toBe('Der Durchgang wurde abgebrochen.');
});

test('adjustLabel: alle Änderungen in einem Satz, unveränderte Teams fehlen', () => {
    const name = (k: string) => `Team ${k}`;
    expect(adjustLabel({ red: 1, blue: -2, green: 0 }, { red: 1, blue: -1 }, name))
        .toBe('Team red 1 Feld vor, Team blue 2 Felder zurück, Team red 1× mehr überspringen, Team blue 1× weniger überspringen');
    expect(adjustLabel({ red: 0 }, {}, name)).toBe('');
});

test('countToZero: die 0 steht noch eine ganze Sekunde da', () => {
    expect([4000, 3001, 3000, 1001, 1000, 1, 0].map(countToZero)).toEqual([3, 3, 2, 1, 0, 0, 0]);
});

test('fieldLabel: hinter dem Ziel wird weitergezählt', () => {
    expect([0, 48, 49, 52].map((p) => fieldLabel(p, 49))).toEqual(['Feld 0', 'Feld 48', 'Ziel', 'Ziel +3']);
});
