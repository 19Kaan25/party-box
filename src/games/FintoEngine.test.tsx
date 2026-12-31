// Die Bildschirme mit festem Spielzustand: was ein Spieler sieht und was ein Tipp schreibt.
// Kein Netzwerk: updateDoc ist ein Fake, die Fragen sind die echten (blf-003 = Einhorn).
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { updateDoc } from '../lib/firestoreBridge';
import type { LobbyView } from '../lib/legacyPatch';
import { field, fill, renderSetup, tap } from '../test/renderSetup';
import FintoEngine from './FintoEngine';

vi.mock('../lib/firestoreBridge', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../lib/firestoreBridge')>()),
    updateDoc: vi.fn(),
}));

const FAR = Date.now() + 60_000;
const players = ['host', 'anna', 'ben'].map((id) => ({
    id, name: id.toUpperCase(), isHost: id === 'host', globalScore: 0, photoURL: null, username: null, discriminator: null,
}));

function lobbyWith(state: Record<string, unknown>): LobbyView {
    return {
        id: 'K4ZP', hostId: 'host', status: 'GAME_IN_PROGRESS', currentGame: 'FINTO', settings: {},
        usedImposterWords: [], customImposterWords: [], players,
        gameState: { round: 0, questionIds: ['blf-003'], seconds: 60, endsAt: FAR, answers: {}, votes: {}, options: [], scores: {}, lastPoints: {}, ...state },
    };
}
const renderAs = (uid: string, lobby: LobbyView) =>
    render(<FintoEngine lobby={lobby} user={{ uid }} isHost={uid === 'host'} db={{}} updateLobbyStatus={vi.fn()} />);
const lastPatch = () => vi.mocked(updateDoc).mock.calls.at(-1)?.[1];

beforeEach(() => { vi.mocked(updateDoc).mockClear(); }); // Klammern: einen zurückgegebenen Fake riefe Vitest zum Aufräumen auf

describe('Lüge schreiben', () => {
    test('die echte Antwort wird abgelehnt, ohne zu schreiben', async () => {
        renderAs('anna', lobbyWith({ phase: 'WRITING' }));
        await userEvent.type(screen.getByLabelText('Deine Lüge'), 'das Einhorn!');
        await userEvent.click(screen.getByRole('button', { name: /Abschicken/ }));
        expect(screen.getByRole('alert')).toHaveTextContent('zu nah an der echten Antwort');
        expect(updateDoc).not.toHaveBeenCalled();
    });
    test('eine Lüge wird unter der eigenen id gespeichert', async () => {
        renderAs('anna', lobbyWith({ phase: 'WRITING' }));
        await userEvent.type(screen.getByLabelText('Deine Lüge'), 'Drache');
        await userEvent.click(screen.getByRole('button', { name: /Abschicken/ }));
        expect(lastPatch()).toEqual({ 'gameState.answers.anna': 'Drache' });
    });
    test('man sieht, wer noch nicht fertig ist', () => {
        renderAs('anna', lobbyWith({ phase: 'WRITING', answers: { anna: 'Drache' } }));
        expect(screen.getByText('1 von 3 haben geschrieben')).toBeInTheDocument();
        expect(screen.getByText('BEN').querySelector('[aria-label="noch nicht fertig"]')).not.toBeNull();
        expect(screen.getByText('ANNA').querySelector('[aria-label="fertig"]')).not.toBeNull();
    });
});

describe('Abstimmen', () => {
    const options = [
        { text: 'Drache', authors: ['anna'] },
        { text: 'Einhorn', authors: [], truth: true },
    ];
    test('die eigene Lüge ist gesperrt, eine fremde Option schreibt den Index', async () => {
        renderAs('anna', lobbyWith({ phase: 'VOTING', options }));
        expect(screen.getByRole('button', { name: /Drache/ })).toBeDisabled();
        await userEvent.click(screen.getByRole('button', { name: 'Einhorn' }));
        expect(lastPatch()).toEqual({ 'gameState.votes.anna': 1 });
    });
    test('der Host löst auf, sobald alle abgestimmt haben: +2 für die Lügnerin, +1 für richtig', () => {
        renderAs('host', lobbyWith({ phase: 'VOTING', options, votes: { host: 0, ben: 1, anna: 1 } }));
        expect(lastPatch()).toEqual({
            'gameState.phase': 'REVEAL',
            'gameState.scores': { anna: 3, ben: 1 },
            'gameState.lastPoints': { anna: 3, ben: 1 },
        });
    });
});

describe('Einstellungen', () => {
    const open = (options: Parameters<typeof renderSetup>[1]) => renderSetup(FintoEngine, options);

    test('unter 3 Spielern kein Start', async () => {
        await open({ players: 2 }).expectBlocked(/mindestens 3/);
    });

    test('Standard: 5 verschiedene Fragen, 60 Sekunden, alles auf null', async () => {
        const before = Date.now();
        const state = await open({ players: 3, state: { scores: { a: 9 }, round: 4 } }).start();
        expect(state).toMatchObject({ phase: 'WRITING', round: 0, seconds: 60, answers: {}, votes: {}, options: [], scores: {}, lastPoints: {} });
        expect(new Set(state!.questionIds as string[]).size).toBe(5);
        expect((state!.endsAt as number) - before).toBeGreaterThanOrEqual(59_000);
        expect((state!.endsAt as number) - before).toBeLessThan(65_000);
    });

    test('Runden und Schreibzeit antippen, die Auswahl überlebt „Nochmal“', async () => {
        const game = open({ players: 3 });
        await tap('10', /^30 ?s$/);
        const state = await game.start();
        expect(state).toMatchObject({ seconds: 30, setup: { rounds: 10, seconds: 30 } });
        expect(state!.questionIds).toHaveLength(10);
        await tap('8', /^90 ?s$/);
        expect((await game.start())!.questionIds).toHaveLength(8);
    });

    test.each([['999', 300], ['2', 5], ['4x5', 45], ['', 60]])('eigene Zeit „%s“ ergibt %i Sekunden', async (typed, seconds) => {
        const game = open({ players: 3 });
        await fill(field(/Eigene Zeit/), typed);
        expect((await game.start())!.seconds).toBe(seconds);
    });

    test('zu lange Zeit wird beim Verlassen so angezeigt, wie sie gespielt wird', async () => {
        open({ players: 3 });
        await fill(field(/Eigene Zeit/), '999');
        await userEvent.tab();
        expect(field(/Eigene Zeit/)).toHaveValue('300');
    });

    test('Mitspieler können nichts ändern und nicht starten', async () => {
        await open({ players: 3, as: 'b' }).expectReadOnly();
    });
});
