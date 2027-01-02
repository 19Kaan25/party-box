import { expect, test } from 'vitest';
import { createInitialGameState, createRestartGameState } from './gameSetup';
import { IMPOSTER_CATEGORIES } from './imposterCategories';

test('Stadt Land Fluss: Neustart behält Modus und Teams, verwirft Spielstand', () => {
    const previous = {
        phase: 'REVIEW',
        setup: { mode: 'TEAMS', teamCount: 2, teams: { red: ['a', 'b'], blue: ['c', 'd'] } },
        categories: ['Stadt'],
        gameScores: { a: 30 },
        teamScores: { red: 60 },
    };
    const next = createRestartGameState('STADT_LAND_FLUSS', previous);
    expect(next.phase).toBe('SETUP');
    expect(next.setup).toEqual(previous.setup);
    expect(next.gameScores).toEqual({});
    expect(next.teamScores).toBeUndefined();
});

test('Jeopardy: Neustart behält Einstellungen und Teams, verwirft Brett und Punkte', () => {
    const previous = {
        phase: 'PLAYING',
        setup: { mode: 'TURNS', seconds: 45, moderatorId: 'm', teams: { red: ['a'], blue: ['b'] } },
        scores: { red: 500 },
        board: { cats: ['x'], dd: null },
    };
    const next = createRestartGameState('JEOPARDY', previous);
    expect(next.phase).toBe('SETUP');
    expect(next.setup).toEqual(previous.setup);
    expect(next.scores).toBeUndefined();
    expect(next.board).toBeUndefined();
});

test('Imposter: startet mit allen Kategorien und Hilfswort', () => {
    expect(createInitialGameState('IMPOSTER').settings).toMatchObject({ selectedCategories: Object.keys(IMPOSTER_CATEGORIES), imposterHint: 'word' });
});

test('Imposter: Neustart behält Einstellungen und bei „Ein Handy“ die Mitspielerliste, verwirft die Runde', () => {
    const sd = { step: 'VOTE', roster: [{ key: 'g', name: 'Gustav' }], sessionUsed: ['Zoo'], round: { word: 'Zoo' }, summary: {} };
    const settings = { imposterCount: 2, selectedCategories: ['tiere'], imposterHint: 'category' };
    const single = createRestartGameState('IMPOSTER', { phase: 'SINGLE_RUNNING', settings: { ...settings, mode: 'SINGLE' }, sd });
    expect(single).toMatchObject({ phase: 'SETUP', settings: { ...settings, mode: 'SINGLE' } });
    expect(single.sd).toEqual({ step: 'SETUP', roster: sd.roster, sessionUsed: ['Zoo'] });
    const multi = createRestartGameState('IMPOSTER', { phase: 'VOTING', settings: { ...settings, mode: 'MULTI' }, word: 'Zoo', imposters: ['a'] });
    expect(multi).toEqual({ phase: 'SETUP', restartVersion: 1, settings: expect.objectContaining({ ...settings, mode: 'MULTI' }) });
});

test('Werwolf, jeder sein Handy: Neustart behält Erzähler, Rollen und Regeln, verwirft die Partie', () => {
    const kept = { setupNarratorId: 'c', setupRoleCounts: { WERWOLF: 1, DORFBEWOHNER: 2 }, setupRules: { witchSelfHeal: false } };
    const next = createRestartGameState('WERWOLF', { phase: 'PLAYING', settings: { mode: 'MULTI' }, ...kept, narrator: 'c', game: {} });
    expect(next).toEqual({ phase: 'SETUP', restartVersion: 1, settings: { mode: 'MULTI' }, ...kept });
});

test('Werwolf auf einem Handy: Neustart behält Liste, Erzähler, Rollen und Sonderregeln, verwirft die Partie', () => {
    const kept = { roster: [{ key: 'g', name: 'Gustav' }], narratorKey: 'g', roleCounts: { WERWOLF: 1 }, rules: { witchSelfHeal: false } };
    const next = createRestartGameState('WERWOLF', { phase: 'SINGLE_RUNNING', settings: { mode: 'SINGLE' }, sd: { ...kept, step: 'PLAY', game: {} } });
    expect(next).toMatchObject({ phase: 'SETUP', settings: { mode: 'SINGLE' } });
    expect(next.sd).toEqual({ step: 'SETUP', ...kept });
});

test('Codenames: Neustart behält Teams, Chefs, Wörter und Einstellungen, verwirft das Spielfeld', () => {
    const kept = {
        teams: { red: ['a', 'b'], blue: ['c', 'd'] }, spymasters: { red: 'a', blue: 'c' },
        pinnedWords: ['Zebrafink'], customWords: ['Zebrafink', 'Yogi'], usedWords: ['Apfel'],
        setup: { packs: ['MARVEL'], chiefSeconds: 60 },
    };
    const next = createRestartGameState('CODENAMES', { ...kept, phase: 'PLAYING', board: [{}], moves: [{}], marks: { b: {} }, startingTeam: 'red', startedAt: 1 });
    expect(next).toEqual({ ...kept, phase: 'TEAM_SETUP', restartVersion: 1 });
    expect(createRestartGameState('CODENAMES')).toEqual({
        phase: 'TEAM_SETUP', restartVersion: 1, teams: { red: [], blue: [] }, spymasters: { red: null, blue: null },
    });
});

test('Wer bin ich?: Neustart behält Modus und Zuweisung, verwirft Begriffe und Stand', () => {
    const kept = { setupMode: 'TARGETED', setupAssignments: { a: 'b', b: 'a' } };
    const next = createRestartGameState('WER_BIN_ICH', { ...kept, phase: 'PLAYING', mode: 'TARGETED', inputArray: [{ userId: 'a', words: ['Yoda'] }], playerState: {} });
    expect(next).toEqual({ ...kept, phase: 'SETUP', restartVersion: 1 });
});
