import { describe, expect, test } from 'vitest';
import {
    buildBoard, effectiveSetup, judge, teamsLeftAfter, windowEnd, STEAL_WINDOW_MS, maxWager, clampWager, activeBuzzer, nextPicker, judgeFor, isBoardDone, timeoutAction, POINTS,
    assignDevice, buzzerGaps, contestantsOf, SHOUT_WINDOW_MS,
    type Category,
} from './jeopardyLogic';

// Wie die echten Dateien: mehrere Fragen pro Punktwert, die Partie zieht eine davon.
const cat = (id: string): Category => ({
    id,
    name: id.toUpperCase(),
    questions: POINTS.flatMap((points) => [1, 2].map((k) => ({ id: `${id}-${points}-${k}`, points, question: `${id} ${points}/${k}?`, answer: `${id}${points}${k}` }))),
});
const CATS = ['a', 'b', 'c', 'd', 'e', 'f'].map(cat);
const fixed = (v: number) => () => v;

describe('buildBoard', () => {
    test('wählt 5 der gewählten Kategorien und legt das Daily Double auf 300–500', () => {
        const board = buildBoard(CATS, ['a', 'b', 'c', 'd', 'e', 'f'], true, fixed(0));
        expect(board.cats).toHaveLength(5);
        expect(new Set(board.cats).size).toBe(5);
        const [, pi] = board.dd!.split('-').map(Number);
        expect(pi).toBeGreaterThanOrEqual(2);
    });
    test('zieht pro Kategorie und Punktwert genau eine passende Frage', () => {
        const board = buildBoard(CATS, ['a', 'b', 'c', 'd', 'e'], false, fixed(0.99));
        expect(board.ids).toHaveLength(5);
        board.cats.forEach((catId, ci) => {
            expect(board.ids[ci]).toEqual(POINTS.map((p) => `${catId}-${p}-2`));
        });
    });
    test('ohne Daily Double kein verdecktes Feld', () => {
        expect(buildBoard(CATS, ['a', 'b', 'c', 'd', 'e'], false, fixed(0.5)).dd).toBeNull();
    });
    test('schon gespielte Fragen kommen erst wieder, wenn es keine neuen mehr gibt', () => {
        const ids = (seen: string[]) => buildBoard(CATS, ['a', 'b', 'c', 'd', 'e'], false, fixed(0), seen).ids.flat();
        expect(ids([])).toContain('a-100-1');
        expect(ids(['a-100-1'])).toContain('a-100-2');
        // Alle gesehen: die am längsten zurückliegende zuerst.
        expect(ids(['a-100-2', 'a-100-1'])).toContain('a-100-2');
    });
    test('unbekannte Kategorien zählen nicht', () => {
        expect(buildBoard(CATS, ['a', 'b', 'x'], false).cats).toEqual(expect.arrayContaining(['a', 'b']));
        expect(buildBoard(CATS, ['a', 'b', 'x'], false).cats).toHaveLength(2);
    });
});

describe('judge: Der Reihe nach', () => {
    const base = { mode: 'TURNS' as const, negative: true, value: 500, team: 'red', teamsLeft: 2 };
    test('Team am Zug richtig: voller Wert', () => {
        expect(judge({ ...base, stage: 'ANSWER' }, true)).toEqual({ delta: 500, next: 'REVEAL' });
    });
    test('Team am Zug falsch: minus halber Wert, dann dürfen andere buzzern', () => {
        expect(judge({ ...base, stage: 'ANSWER' }, false)).toEqual({ delta: -250, next: 'OPEN' });
    });
    test('Abstauber: plus oder minus halber Wert', () => {
        expect(judge({ ...base, stage: 'OPEN' }, true)).toEqual({ delta: 250, next: 'REVEAL' });
        expect(judge({ ...base, stage: 'OPEN', teamsLeft: 0 }, false)).toEqual({ delta: -250, next: 'REVEAL' });
    });
    test('Abstauber falsch: das nächste Team in der Buzz-Reihenfolge darf noch', () => {
        expect(judge({ ...base, stage: 'OPEN', teamsLeft: 1 }, false)).toEqual({ delta: -250, next: 'OPEN' });
    });
    test('100er Frage: halbe Punkte bleiben ganzzahlig', () => {
        expect(judge({ ...base, value: 100, stage: 'ANSWER' }, false).delta).toBe(-50);
    });
});

describe('judge: Buzzer', () => {
    const base = { mode: 'BUZZER' as const, negative: true, value: 300, team: 'red', stage: 'OPEN' as const };
    test('richtig: voller Wert', () => {
        expect(judge({ ...base, teamsLeft: 2 }, true)).toEqual({ delta: 300, next: 'REVEAL' });
    });
    test('falsch: voller Abzug, weiter für die übrigen Teams', () => {
        expect(judge({ ...base, teamsLeft: 1 }, false)).toEqual({ delta: -300, next: 'OPEN' });
    });
    test('falsch ohne übrige Teams: Lösung zeigen', () => {
        expect(judge({ ...base, teamsLeft: 0 }, false)).toEqual({ delta: -300, next: 'REVEAL' });
    });
    test('Minuspunkte abgeschaltet', () => {
        expect(judge({ ...base, negative: false, teamsLeft: 1 }, false).delta).toBe(0);
    });
});

describe('Daily Double', () => {
    test('Einsatz statt Feldwert, kein Abstauben', () => {
        const dd = { mode: 'TURNS' as const, negative: true, value: 300, team: 'red', teamsLeft: 2, stage: 'ANSWER' as const, wager: 800 };
        expect(judge(dd, true)).toEqual({ delta: 800, next: 'REVEAL' });
        expect(judge(dd, false)).toEqual({ delta: -800, next: 'REVEAL' });
    });
    test('Höchsteinsatz: eigene Punkte oder 500, Mindesteinsatz 5', () => {
        expect(maxWager(1200)).toBe(1200);
        expect(maxWager(-200)).toBe(500);
        expect(clampWager(2, 0)).toBe(5);
        expect(clampWager(9999, 700)).toBe(700);
        expect(clampWager(Number.NaN, 0)).toBe(5);
    });
});

describe('activeBuzzer', () => {
    const teamOf = (id: string) => ({ a: 'red', b: 'blue', c: 'blue', d: 'green' } as Record<string, string>)[id] ?? null;
    test('erster Buzz eines noch zugelassenen Teams', () => {
        expect(activeBuzzer(['a', 'b', 'd'], teamOf, ['red'])).toEqual({ id: 'b', team: 'blue' });
    });
    test('Unbekannte (z. B. Moderator) zählen nicht', () => {
        expect(activeBuzzer(['m', 'd'], teamOf, [])).toEqual({ id: 'd', team: 'green' });
    });
    test('niemand mehr übrig', () => {
        expect(activeBuzzer(['b', 'c'], teamOf, ['blue'])).toBeNull();
        expect(activeBuzzer(undefined, teamOf, [])).toBeNull();
    });
});

describe('nextPicker', () => {
    const order = ['red', 'blue', 'green'];
    test('Der Reihe nach: immer das nächste Team, egal wer richtig lag', () => {
        expect(nextPicker({ mode: 'TURNS', order, picker: 'blue', winner: 'red' })).toBe('green');
        expect(nextPicker({ mode: 'TURNS', order, picker: 'green', winner: null })).toBe('red');
    });
    test('Buzzer: wer richtig lag, sonst bleibt es', () => {
        expect(nextPicker({ mode: 'BUZZER', order, picker: 'blue', winner: 'green' })).toBe('green');
        expect(nextPicker({ mode: 'BUZZER', order, picker: 'blue', winner: null })).toBe('blue');
    });
});

describe('judgeFor: genau eine Person wertet', () => {
    const members = { red: ['h', 'x'], blue: ['y'], green: ['z'] };
    test('Moderator wertet immer', () => {
        expect(judgeFor({ moderatorId: 'm', hostId: 'h', members, order: ['red', 'blue', 'green'], answering: 'blue' })).toBe('m');
    });
    test('ohne Moderator der Host, außer sein Team antwortet', () => {
        expect(judgeFor({ moderatorId: null, hostId: 'h', members, order: ['red', 'blue', 'green'], answering: 'blue' })).toBe('h');
        expect(judgeFor({ moderatorId: null, hostId: 'h', members, order: ['red', 'blue', 'green'], answering: 'red' })).toBe('y');
    });
});

test('isBoardDone: alle 25 Felder gespielt', () => {
    const used = Object.fromEntries(Array.from({ length: 24 }, (_, i) => [`${Math.floor(i / 5)}-${i % 5}`, { team: null }]));
    expect(isBoardDone(used, 5)).toBe(false);
    expect(isBoardDone({ ...used, '4-4': { team: null } }, 5)).toBe(true);
});

describe('timeoutAction', () => {
    test('Team am Zug: Zeit um wertet nie von selbst, das macht der Wertende', () => {
        expect(timeoutAction('ANSWER', false)).toBeNull();
    });
    test('niemand buzzert: Lösung zeigen', () => {
        expect(timeoutAction('OPEN', false)).toBe('REVEAL');
    });
    test('abgestaubt, aber zu langsam geantwortet: zählt als falsch', () => {
        expect(timeoutAction('OPEN', true)).toBe('WRONG');
    });
});

describe('effectiveSetup', () => {
    test('Standard: Der Reihe nach, 30 s, alle Kategorien, kein Moderator', () => {
        const setup = effectiveSetup(undefined, ['a', 'b'], CATS);
        expect(setup).toMatchObject({ mode: 'TURNS', seconds: 30, moderatorId: null, dailyDouble: true, negative: true, play: 'SOLO' });
        expect(setup.categories).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    });
    test('Moderator, der die Lobby verlassen hat, fällt weg', () => {
        expect(effectiveSetup({ moderatorId: 'weg' }, ['a', 'b'], CATS).moderatorId).toBeNull();
        expect(effectiveSetup({ moderatorId: 'a' }, ['a', 'b'], CATS).moderatorId).toBe('a');
    });
    test('Antwortzeit wird auf 5–300 s begrenzt, unbekannte Kategorien fallen raus', () => {
        expect(effectiveSetup({ seconds: 2 }, [], CATS).seconds).toBe(5);
        expect(effectiveSetup({ seconds: 999 }, [], CATS).seconds).toBe(300);
        expect(effectiveSetup({ categories: ['a', 'alt'] }, [], CATS).categories).toEqual(['a']);
    });
});

describe('Abstauben: 5-Sekunden-Fenster und Buzz-Reihenfolge', () => {
    const order = ['red', 'blue', 'green'];
    test('nach falscher Antwort des Teams am Zug öffnet ein 5-s-Fenster, das nicht neu startet', () => {
        expect(windowEnd({ mode: 'TURNS', stage: 'ANSWER', now: 1000, endsAt: 0, seconds: 30 })).toBe(1000 + STEAL_WINDOW_MS);
        expect(windowEnd({ mode: 'TURNS', stage: 'OPEN', now: 4000, endsAt: 6000, seconds: 30 })).toBe(6000);
    });
    test('Buzzer-Modus: nach falscher Antwort neues Fenster mit der Antwortzeit', () => {
        expect(windowEnd({ mode: 'BUZZER', stage: 'OPEN', now: 4000, endsAt: 6000, seconds: 30 })).toBe(34000);
    });
    test('Fenster noch offen: alle Teams, die noch nicht dran waren und nicht gespickt haben', () => {
        expect(teamsLeftAfter({ mode: 'TURNS', stage: 'OPEN', windowOpen: true, order, out: ['red', 'blue'], nextQueued: null })).toBe(1);
    });
    test('Fenster zu: nur wer schon in der Reihenfolge steht', () => {
        expect(teamsLeftAfter({ mode: 'TURNS', stage: 'OPEN', windowOpen: false, order, out: ['red', 'blue'], nextQueued: { id: 'g', team: 'green' } })).toBe(1);
        expect(teamsLeftAfter({ mode: 'TURNS', stage: 'OPEN', windowOpen: false, order, out: ['red', 'blue'], nextQueued: null })).toBe(0);
    });
    test('Team am Zug falsch: alle anderen Teams dürfen buzzern', () => {
        expect(teamsLeftAfter({ mode: 'TURNS', stage: 'ANSWER', windowOpen: true, order, out: ['red'], nextQueued: null })).toBe(2);
    });
});

describe('Auf Fernseher spielen', () => {
    const players = [{ id: 'tv', name: 'Tom' }, { id: 'mod', name: 'Mia' }, { id: 'x', name: 'Xaver' }];
    const guest = { key: 'guest-1', name: 'Oma', userId: null };
    const ids = players.map((p) => p.id);

    test('immer „Der Reihe nach“ ohne Daily Double, egal was vorher eingestellt war', () => {
        const raw = { tv: true, mode: 'BUZZER' as const, dailyDouble: true };
        expect(effectiveSetup(raw, ids, CATS)).toMatchObject({ mode: 'TURNS', dailyDouble: false, steal: 'SHOUT', handOver: false });
        expect(effectiveSetup({ ...raw, tv: false }, ids, CATS)).toMatchObject({ mode: 'BUZZER', dailyDouble: true });
    });
    test('ein Fernseher-Handy, das weg ist, fällt raus', () => {
        expect(effectiveSetup({ tv: true, tvId: 'weg' }, ids, CATS).tvId).toBeNull();
        expect(effectiveSetup({ tv: true, tvId: 'tv' }, ids, CATS).tvId).toBe('tv');
    });
    test('Geräte zuweisen: das Handy der anderen Rolle tauscht mit ihr', () => {
        const now = { tvId: 'tv', moderatorId: 'mod' };
        expect(assignDevice(now, 'tv', 'x')).toEqual({ tvId: 'x', moderatorId: 'mod' });
        expect(assignDevice(now, 'tv', 'mod')).toEqual({ tvId: 'mod', moderatorId: 'tv' });
        expect(assignDevice(now, 'moderator', 'tv')).toEqual({ tvId: 'mod', moderatorId: 'tv' });
    });
    test('fester Moderator spielt nicht mit, Gäste und das Fernseher-Handy schon', () => {
        const roster = [guest, ...players.map((p) => ({ key: p.id, name: p.name, userId: p.id }))];
        const setup = effectiveSetup({ tv: true, tvId: 'tv', moderatorId: 'mod', roster }, ids, CATS);
        expect(contestantsOf(setup, players).map((p) => p.id)).toEqual(['guest-1', 'tv', 'x']);
        expect(contestantsOf({ ...setup, handOver: true }, players).map((p) => p.id)).toEqual(['guest-1', 'tv', 'mod', 'x']);
    });
    test('ohne Fernseher spielen nur Lobby-Mitglieder mit, gespeicherte Gäste zählen nicht', () => {
        const setup = effectiveSetup({ tv: false, moderatorId: 'mod', roster: [guest] }, ids, CATS);
        expect(contestantsOf(setup, players).map((p) => p.id)).toEqual(['tv', 'x']);
    });
    test('Buzzer: Fernseher-, Moderator-Handy und Gäste zählen nicht als Buzzer', () => {
        const devices = { playerIds: ids, tvId: 'tv', moderatorId: 'mod' };
        expect(buzzerGaps({ ...devices, sides: { red: ['x', 'guest-1'], blue: ['tv', 'mod', 'guest-2'] } })).toEqual(['blue']);
        expect(buzzerGaps({ ...devices, sides: { red: ['x'] } })).toEqual([]);
        expect(buzzerGaps({ ...devices, sides: { red: ['weg'] } })).toEqual(['red']);
    });
    test('Reinrufen: 10 s statt 5 s, weil der Moderator erst reagieren muss', () => {
        expect(windowEnd({ mode: 'TURNS', stage: 'ANSWER', now: 1000, endsAt: 0, seconds: 30, stealMs: SHOUT_WINDOW_MS })).toBe(11_000);
    });
    test('Reinrufen: jede weitere falsche Antwort startet die 10 s neu', () => {
        expect(windowEnd({ mode: 'TURNS', stage: 'OPEN', now: 20_000, endsAt: 11_000, seconds: 30, stealMs: SHOUT_WINDOW_MS, restarts: true })).toBe(30_000);
    });
});
