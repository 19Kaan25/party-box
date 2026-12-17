import { expect, test } from 'vitest';
import { createRestartGameState } from './gameSetup';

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
