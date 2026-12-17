import { describe, expect, test } from 'vitest';
import { normalize, matchesLetter, deciders, scoreRound, teamRound, placeNewcomers, pickLetter, canFinish, type Votes, type Referee } from './slfLogic';

describe('pickLetter: kein Buchstabe doppelt in einer Partie', () => {
    test('nie ein schon gespielter oder ausgeschlossener Buchstabe', () => {
        const used: string[] = [];
        for (let i = 0; i < 24; i++) used.push(pickLetter(['Q', 'X'], used));
        expect(new Set(used).size).toBe(24);
        expect(used).not.toContain('Q');
        expect(used).not.toContain('X');
    });
    test('sind alle durch, geht es von vorn los (ohne die ausgeschlossenen)', () => {
        const all = 'ABCDEFGHIJKLMNOPQRSTUVWXY'.split('');
        expect(pickLetter(['Z'], all, () => 0)).toBe('A');
        expect(pickLetter(['A'], all.filter((l) => l !== 'A').concat('Z'), () => 0)).toBe('B');
    });
    test('alles ausgeschlossen: A als Notlösung', () => {
        expect(pickLetter('ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''), [])).toBe('A');
    });
});

describe('normalize: was als dasselbe Wort gilt', () => {
    test('Groß/klein, Umlaute, ß, Satzzeichen und Leerzeichen', () => {
        expect(normalize(' München ')).toBe(normalize('muenchen'));
        expect(normalize('Straße')).toBe(normalize('Strasse'));
        expect(normalize('St. Pölten')).toBe(normalize('st poelten'));
        expect(normalize('Café')).toBe(normalize('cafe'));
    });
    test('führender Artikel zählt nicht', () => {
        expect(normalize('Der Rhein')).toBe(normalize('Rhein'));
        expect(normalize('die Ärzte')).toBe(normalize('Ärzte'));
    });
    test('ein Wort, das nur aus einem Artikel besteht, bleibt erhalten', () => {
        expect(normalize('Das')).toBe('das');
    });
});

describe('matchesLetter: Anfangsbuchstabe', () => {
    test('normaler Treffer, Umlaut zählt als Grundbuchstabe', () => {
        expect(matchesLetter('Berlin', 'B')).toBe(true);
        expect(matchesLetter('Österreich', 'O')).toBe(true);
        expect(matchesLetter('Berlin', 'K')).toBe(false);
    });
    test('mit und ohne Artikel gültig, damit "Das Boot" bei D und bei B passt', () => {
        expect(matchesLetter('Der Rhein', 'R')).toBe(true);
        expect(matchesLetter('Das Boot', 'D')).toBe(true);
        expect(matchesLetter('Das Boot', 'B')).toBe(true);
    });
});

describe('deciders: wer über eine Antwort entscheidet', () => {
    const pool = ['a', 'b', 'c', 'd'];
    test('Abstimmung: alle außer dem Verfasser, auch sein Team', () => {
        expect(deciders(pool, ['a'], 'VOTE', 'h')).toEqual(['b', 'c', 'd']);
    });
    test('sind alle betroffen, stimmen alle ab', () => {
        expect(deciders(['a', 'b'], ['a', 'b'], 'VOTE', 'h')).toEqual(['a', 'b']);
    });
    test('Host entscheidet: nur der Host, auch über die eigene Antwort', () => {
        expect(deciders(pool, ['c'], 'HOST', 'a')).toEqual(['a']);
        expect(deciders(pool, ['a'], 'HOST', 'a')).toEqual(['a']);
    });
});

const cats = ['Stadt'];
const pool = ['a', 'b', 'c', 'd'];
const cell = (r: ReturnType<typeof scoreRound>, id: string) => r.cells[id][0];
const run = (answers: Record<string, string>, votes: Votes = {}, opts: { referee?: Referee; voters?: string[] } = {}) =>
    scoreRound({
        categories: cats,
        letter: 'B',
        answers: Object.fromEntries(Object.entries(answers).map(([id, w]) => [id, { Stadt: w }])),
        votes,
        voters: opts.voters ?? pool,
        referee: opts.referee ?? 'VOTE',
        host: 'a',
    });

describe('scoreRound: Grundpunkte', () => {
    test('einzige gültige Antwort 20, sonst 10, leer 0', () => {
        expect(run({ a: 'Berlin', b: '' }).total).toEqual({ a: 20, b: 0 });
        expect(run({ a: 'Berlin', b: 'Bremen' }).total).toEqual({ a: 10, b: 10 });
    });
    test('gleiche Antworten nach Normalisierung: beide 5', () => {
        expect(run({ a: 'Bad Tölz', b: 'bad toelz', c: 'Bonn' }).total).toEqual({ a: 5, b: 5, c: 10 });
    });
});

describe('scoreRound: Ungültig (Abstimmung)', () => {
    test('mehr als die Hälfte aller Anwesenden muss ablehnen; der Verfasser zählt als „bleibt“', () => {
        // 4 Anwesende → 3 Ablehnungen nötig, und nur b, c, d dürfen
        const votes: Votes = { a: { 0: { b: 'reject', c: 'reject', d: 'reject' } } };
        const r = run({ a: 'Bxyz', b: 'Bonn' }, votes);
        expect(cell(r, 'a')).toMatchObject({ valid: false, points: 0, flip: 3, needed: 3 });
        // Bonn ist jetzt die einzige gültige Antwort
        expect(r.total.b).toBe(20);
    });
    test('2 von 4 reichen nicht', () => {
        const votes: Votes = { a: { 0: { b: 'reject', c: 'reject' } } };
        expect(cell(run({ a: 'Berlin' }, votes), 'a')).toMatchObject({ valid: true, flip: 2, needed: 3 });
    });
    test('die eigene Stimme des Verfassers zählt nicht', () => {
        const votes: Votes = { a: { 0: { a: 'reject', b: 'reject' } } };
        expect(cell(run({ a: 'Berlin' }, votes), 'a')).toMatchObject({ valid: true, flip: 1 });
    });
    test('wer nicht anwesend ist, zählt nicht; zu zweit reicht die eine andere Stimme', () => {
        const votes: Votes = { a: { 0: { b: 'reject' } } };
        expect(cell(run({ a: 'Berlin' }, votes, { voters: ['a', 'b'] }), 'a').valid).toBe(false);
    });
    test('Teams gleich groß: die Gegner allein kippen nichts, einer aus dem eigenen Team muss zustimmen', () => {
        const six = ['a', 'b', 'c', 'd', 'e', 'f']; // a b c gegen d e f
        const opp: Votes = { a: { 0: { d: 'reject', e: 'reject', f: 'reject' } } };
        expect(cell(run({ a: 'Berlin' }, opp, { voters: six }), 'a')).toMatchObject({ valid: true, flip: 3, needed: 4 });
        const withMate: Votes = { a: { 0: { b: 'reject', d: 'reject', e: 'reject', f: 'reject' } } };
        expect(cell(run({ a: 'Berlin' }, withMate, { voters: six }), 'a').valid).toBe(false);
    });
});

describe('scoreRound: Host entscheidet', () => {
    test('ein Tipp des Hosts reicht, andere Stimmen zählen nicht', () => {
        expect(cell(run({ b: 'Berlin' }, { b: { 0: { a: 'reject' } } }, { referee: 'HOST' }), 'b'))
            .toMatchObject({ valid: false, flip: 1, needed: 1 });
        expect(cell(run({ b: 'Berlin' }, { b: { 0: { c: 'reject', d: 'reject' } } }, { referee: 'HOST' }), 'b').valid).toBe(true);
    });
    test('auch über die eigene Antwort und über Doppelt', () => {
        expect(cell(run({ a: 'Berlin' }, { a: { 0: { a: 'reject' } } }, { referee: 'HOST' }), 'a').valid).toBe(false);
        const r = run({ b: 'Brandenburg an der Havel', c: 'Brandenburg' }, { b: { 0: { a: 'dup' } } }, { referee: 'HOST' });
        expect(r.total).toEqual({ b: 5, c: 10 });
    });
});

describe('scoreRound: falscher Buchstabe', () => {
    test('automatisch 0 Punkte, ohne Abstimmung', () => {
        expect(cell(run({ a: 'Köln' }), 'a')).toMatchObject({ letterOk: false, valid: false, points: 0 });
    });
    test('die Mehrheit kann mit "zählt doch" widersprechen', () => {
        const votes: Votes = { a: { 0: { b: 'accept', c: 'accept', d: 'accept' } } };
        expect(cell(run({ a: '7 Berge' }, votes), 'a')).toMatchObject({ letterOk: false, valid: true, points: 20 });
    });
    test('"reject" kippt eine falsch-geschriebene Antwort nicht zurück ins Gültige', () => {
        const votes: Votes = { a: { 0: { b: 'reject', c: 'reject', d: 'reject' } } };
        expect(cell(run({ a: 'Köln' }), 'a').valid).toBe(false);
        expect(cell(run({ a: 'Köln' }, votes), 'a').valid).toBe(false);
    });
});

describe('scoreRound: Doppelt', () => {
    test('Mehrheit markiert eine Antwort als doppelt: 5 Punkte, gleiche Schwelle wie Ungültig', () => {
        // 4 Anwesende → 3 nötig; abstimmen dürfen alle außer dem Verfasser
        const votes: Votes = { a: { 0: { b: 'dup', c: 'dup', d: 'dup' } } };
        const r = run({ a: 'Brandenburg an der Havel', b: 'Brandenburg', c: 'Bonn' }, votes);
        expect(cell(r, 'a')).toMatchObject({ valid: true, duplicate: true, points: 5, dup: 3, needed: 3 });
        expect(r.total).toEqual({ a: 5, b: 10, c: 10 });
    });
    test('jede Stimme zählt mit, auch die eines anderen „Doppelten“', () => {
        // b hat die Partner-Antwort geschrieben, darf über a aber abstimmen
        const votes: Votes = { a: { 0: { b: 'dup' } } };
        expect(cell(run({ a: 'Brandenburg an der Havel', b: 'Brandenburg' }, votes), 'a')).toMatchObject({ dup: 1, needed: 3, duplicate: false });
    });
    test('ohne Mehrheit bleibt es bei 10', () => {
        const votes: Votes = { a: { 0: { c: 'dup', d: 'dup' } } };
        expect(run({ a: 'Brandenburg an der Havel', b: 'Brandenburg' }, votes).total).toEqual({ a: 10, b: 10 });
    });
    test('ungültig schlägt doppelt: 0 Punkte', () => {
        const votes: Votes = { a: { 0: { b: 'reject', c: 'reject', d: 'reject' } } };
        expect(cell(run({ a: 'Bxyz' }, votes), 'a')).toMatchObject({ valid: false, points: 0 });
    });
});

describe('teamRound: ungleich große Teams', () => {
    const teams = { red: ['a', 'b', 'c'], blue: ['d', 'e'] };
    const total = { a: 10, b: 10, c: 10, d: 20, e: 10 };
    test('kleineres Team wird auf die Größe des größten hochgerechnet', () => {
        const r = teamRound({ total, teams, submitted: ['a', 'b', 'c', 'd', 'e'] });
        expect(r.red).toEqual({ sum: 30, active: 3, factor: 1, score: 30 });
        expect(r.blue).toEqual({ sum: 30, active: 2, factor: 1.5, score: 45 });
    });
    test('gleich große Teams: einfach die Summe', () => {
        const r = teamRound({ total, teams, submitted: ['a', 'b', 'd', 'e'] });
        expect(r.red.score).toBe(20);
        expect(r.blue.score).toBe(30);
    });
    test('wer nicht abgegeben hat (weg), zählt nicht zur Teamgröße', () => {
        const r = teamRound({ total, teams, submitted: ['a', 'd', 'e'] });
        expect(r.red).toEqual({ sum: 10, active: 1, factor: 2, score: 20 });
    });
    test('entspricht „fehlende Spieler bekommen den Teamdurchschnitt“', () => {
        // 2 gegen 4: 100 + 300 = 400, plus 2 × Ø 200 = 800
        const r = teamRound({ total: { a: 100, b: 300, c: 0, d: 0, e: 0, f: 0 }, teams: { red: ['a', 'b'], blue: ['c', 'd', 'e', 'f'] }, submitted: ['a', 'b', 'c', 'd', 'e', 'f'] });
        expect(r.red.score).toBe(400 + 2 * 200);
    });
    test('Ausgleich ausgeschaltet: einfach die Summe', () => {
        const r = teamRound({ total, teams, submitted: ['a', 'b', 'c', 'd', 'e'], balance: false });
        expect(r.blue).toEqual({ sum: 30, active: 2, factor: 1, score: 30 });
    });
    test('Team ohne Abgabe bekommt 0', () => {
        expect(teamRound({ total, teams, submitted: ['a'] }).blue).toEqual({ sum: 0, active: 0, factor: 0, score: 0 });
    });
});

describe('placeNewcomers', () => {
    test('Neue landen im jeweils kleinsten Team, Weggegangene bleiben drin', () => {
        const teams = { red: ['a', 'b'], blue: ['c'] };
        expect(placeNewcomers(teams, ['a', 'b', 'c', 'x', 'y'])).toEqual({ red: ['a', 'b', 'y'], blue: ['c', 'x'] });
        expect(placeNewcomers(teams, ['a'])).toBe(teams);
    });
});

describe('canFinish: „Fertig“ erst, wenn alles passt', () => {
    const cats2 = ['Stadt', 'Land'];
    test('alle Felder mit dem Rundenbuchstaben', () => {
        expect(canFinish({ Stadt: 'Berlin', Land: 'Belgien' }, cats2, 'B')).toBe(true);
        expect(canFinish({ Stadt: 'Berlin', Land: 'die Bahamas' }, cats2, 'B')).toBe(true);
    });
    test('ein Feld leer oder nur Leerzeichen', () => {
        expect(canFinish({ Stadt: 'Berlin' }, cats2, 'B')).toBe(false);
        expect(canFinish({ Stadt: 'Berlin', Land: '  ' }, cats2, 'B')).toBe(false);
    });
    test('ein Feld mit falschem Anfangsbuchstaben', () => {
        expect(canFinish({ Stadt: 'Berlin', Land: 'Kanada' }, cats2, 'B')).toBe(false);
    });
});
