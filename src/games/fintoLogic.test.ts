import { describe, expect, test } from 'vitest';
import { isTooClose, buildOptions, scoreRound, clampSeconds, drawQuestionIds, type Question } from './fintoLogic';
import QUESTIONS from '../constants/fintoQuestions.json';

const Q: Question = {
    id: 'blf-x',
    question: 'Welches Fabeltier ist das Nationaltier Schottlands?',
    answer: 'Einhorn',
    acceptedAnswers: ['Einhorn', 'Das Einhorn', 'Unicorn'],
    explanation: '…',
};
const fixed = (v: number) => () => v;

describe('isTooClose', () => {
    test('trifft answer und acceptedAnswers in jeder Schreibweise', () => {
        expect(isTooClose('  ein   einhorn. ', Q)).toBe(true);
        expect(isTooClose('UNICORN!', Q)).toBe(true);
        const koeln = { ...Q, answer: 'Kölner Straße', acceptedAnswers: [] };
        expect(isTooClose('Die koelner-strasse', koeln)).toBe(true);
    });
    test('eine echte Lüge geht durch', () => {
        expect(isTooClose('Drache', Q)).toBe(false);
    });
});

describe('buildOptions', () => {
    test('fasst gleiche Lügen zusammen, mischt die Wahrheit dazu', () => {
        const options = buildOptions({ a: 'Drache', b: 'der Drache', c: 'Greif' }, Q, fixed(0));
        expect(options).toHaveLength(3);
        expect(options.find((o) => o.truth)?.text).toBe('Einhorn');
        expect(options.find((o) => o.text === 'Drache')?.authors).toEqual(['a', 'b']);
    });
    test('leere Eingaben und Treffer auf die Lösung fallen raus', () => {
        const options = buildOptions({ a: '   ', b: 'Unicorn' }, Q, fixed(0));
        expect(options).toEqual([{ text: 'Einhorn', authors: [], truth: true }]);
    });
    test('mischt mit dem übergebenen Zufall', () => {
        const first = buildOptions({ a: 'Drache' }, Q, fixed(0)).map((o) => o.text);
        const last = buildOptions({ a: 'Drache' }, Q, fixed(0.99)).map((o) => o.text);
        expect(first).not.toEqual(last);
    });
});

describe('scoreRound', () => {
    const options = [
        { text: 'Drache', authors: ['a', 'b'] },
        { text: 'Einhorn', authors: [], truth: true as const },
        { text: 'Greif', authors: ['c'] },
    ];
    test('+2 für jeden Autor pro hereingefallenem Mitspieler, +1 für die Wahrheit', () => {
        expect(scoreRound(options, { c: 0, a: 1, d: 0 }, ['a', 'b', 'c', 'd'])).toEqual({ a: 5, b: 4 });
    });
    test('die eigene Lüge bringt nichts, Stimmen von Gegangenen zählen nicht', () => {
        expect(scoreRound(options, { c: 2, x: 0 }, ['a', 'b', 'c'])).toEqual({});
    });
});

describe('clampSeconds', () => {
    test('5 bis 300, sonst 60', () => {
        expect(clampSeconds('2')).toBe(5);
        expect(clampSeconds('999')).toBe(300);
        expect(clampSeconds('')).toBe(60);
        expect(clampSeconds(90)).toBe(90);
    });
});

describe('drawQuestionIds', () => {
    test('zieht ohne Wiederholung und höchstens so viele, wie es gibt', () => {
        const ids = drawQuestionIds(['a', 'b', 'c'], 10, fixed(0.3));
        expect([...ids].sort()).toEqual(['a', 'b', 'c']);
    });
});

describe('fintoQuestions.json', () => {
    const list = QUESTIONS.questions as Question[];
    test('eindeutige ids und alle Pflichtfelder', () => {
        expect(new Set(list.map((q) => q.id)).size).toBe(list.length);
        for (const q of list) {
            expect(q.question && q.answer && q.explanation, q.id).toBeTruthy();
            expect(q.acceptedAnswers.length, q.id).toBeGreaterThan(0);
        }
    });
    test('answer selbst gilt immer als zu nah', () => {
        for (const q of list) expect(isTooClose(q.answer, q), q.id).toBe(true);
    });
});
