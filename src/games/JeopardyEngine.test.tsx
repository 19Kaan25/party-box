// Die Bildschirme mit festem Spielzustand: was Moderator und Spieler sehen und was ein Tipp schreibt.
// Kein Netzwerk: updateDoc ist ein Fake, der Fragenkatalog ein Test-Katalog.
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { updateDoc } from '../lib/firestoreBridge';
import type { LobbyView } from '../lib/legacyPatch';
import JeopardyEngine from './JeopardyEngine';

vi.mock('../lib/firestoreBridge', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../lib/firestoreBridge')>()),
    updateDoc: vi.fn(),
}));
vi.mock('./jeopardyCatalog', () => ({
    CATEGORIES: ['a', 'b', 'c', 'd', 'e'].map((id) => ({
        id,
        name: `Kategorie ${id.toUpperCase()}`,
        // `x` ist eine zweite 100er Frage: Damit lässt sich prüfen, welche der beiden gezogen wird.
        questions: [100, 200, 300, 400, 500, '100x'].map((k) => ({
            id: `${id}${k}`, points: parseInt(String(k)), question: `Frage ${id}${k}`, answer: `Antwort ${id}${k}`,
        })),
    })),
}));

const FAR = Date.now() + 60_000;
const players = ['mod', 'r1', 'b1', 'g1'].map((id) => ({
    id, name: id.toUpperCase(), isHost: id === 'mod', globalScore: 0, photoURL: null, username: null, discriminator: null,
}));

function lobbyWith(clue: Record<string, unknown> | null, buzz: Record<string, string[]> = {}): LobbyView {
    return {
        id: 'K4ZP', hostId: 'mod', status: 'GAME_IN_PROGRESS', currentGame: 'JEOPARDY', settings: {},
        usedImposterWords: [], customImposterWords: [], players,
        gameState: {
            phase: 'PLAYING',
            cfg: { mode: 'TURNS', seconds: 30, dailyDouble: false, negative: true, moderatorId: 'mod', solo: false },
            members: { red: ['r1'], blue: ['b1'], green: ['g1'] },
            order: ['red', 'blue', 'green'],
            scores: { red: 0, blue: 100, green: 0 },
            board: { cats: ['a', 'b', 'c', 'd', 'e'], ids: ['a', 'b', 'c', 'd', 'e'].map((id) => [100, 200, 300, 400, 500].map((p) => `${id}${p}`)), dd: null },
            used: {},
            picker: 'red',
            n: 1,
            clue,
            buzz,
        },
    };
}
const answerClue = { n: 1, cell: '1-4', stage: 'ANSWER', team: 'red', openAt: 0, endsAt: FAR, tried: [], peek: [], log: [] };

function renderAs(uid: string, lobby: LobbyView) {
    render(<JeopardyEngine lobby={lobby} user={{ uid }} isHost={uid === 'mod'} db={{}} updateLobbyStatus={vi.fn()} />);
}

beforeEach(() => { vi.mocked(updateDoc).mockClear(); localStorage.clear(); });

describe('Moderator', () => {
    test('sieht Frage und Lösung und wertet richtig: +500 für das Team am Zug', async () => {
        renderAs('mod', lobbyWith(answerClue));
        expect(screen.getByText('Frage b500')).toBeInTheDocument();
        expect(screen.getByText('Antwort b500')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: /Richtig/ }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
            'gameState.phase': 'PLAYING',
            'gameState.scores.red': 500,
            'gameState.clue.stage': 'REVEAL',
            'gameState.clue.winner': 'red',
        }));
    });

    test('falsch: −250 und das andere Team darf abstauben', async () => {
        renderAs('mod', lobbyWith(answerClue));
        await userEvent.click(screen.getByRole('button', { name: /Falsch/ }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
            'gameState.scores.red': -250,
            'gameState.clue.stage': 'OPEN',
            'gameState.clue.tried': ['red'],
        }));
    });

    test('Abstauben falsch, Fenster noch offen: das nächste Team in der Reihenfolge ist dran, das Fenster läuft weiter', async () => {
        const open = { ...answerClue, stage: 'OPEN', tried: ['red'] };
        renderAs('mod', lobbyWith(open, { 1: ['b1', 'g1'] }));
        expect(screen.getByText(/B1 \(Team Blau\) hat gebuzzert/)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: /Falsch/ }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
            'gameState.scores.blue': -150,
            'gameState.clue.stage': 'OPEN',
            'gameState.clue.tried': ['red', 'blue'],
            'gameState.clue.endsAt': FAR,
        }));
    });

    test('Abstauben falsch, Fenster zu und niemand mehr in der Reihenfolge: Lösung', async () => {
        const open = { ...answerClue, stage: 'OPEN', tried: ['red'], endsAt: Date.now() - 1000 };
        renderAs('mod', lobbyWith(open, { 1: ['b1'] }));
        await userEvent.click(screen.getByRole('button', { name: /Falsch/ }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
            'gameState.clue.stage': 'REVEAL',
            'gameState.clue.winner': null,
        }));
    });

    test('Antwort in der letzten Sekunde: nach Ablauf zählt nichts von selbst als falsch, „Richtig“ gilt weiter', async () => {
        renderAs('mod', lobbyWith({ ...answerClue, endsAt: Date.now() - 20_000 }));
        expect(updateDoc).not.toHaveBeenCalled();
        expect(screen.getByText(/Zeit ist um/)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: /Richtig/ }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
            'gameState.scores.red': 500, 'gameState.clue.stage': 'REVEAL', 'gameState.clue.winner': 'red',
        }));
    });

    test('ändert Punkte von Hand', async () => {
        renderAs('mod', lobbyWith(null));
        await userEvent.click(screen.getByRole('button', { name: 'Team Blau: 100 Punkte dazu' }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), { 'gameState.scores.blue': 200 });
    });
});

describe('Spieler', () => {
    test('sieht, welches Team er ist und welches dran ist', () => {
        renderAs('b1', lobbyWith(answerClue));
        expect(screen.getByText('Du bist Team Blau')).toBeInTheDocument();
        expect(screen.getByText('Team Rot antwortet')).toBeInTheDocument();
    });

    test('Antippen eines Teams im Spielstand zeigt seine Mitglieder', async () => {
        renderAs('mod', lobbyWith(null));
        expect(screen.queryByText('G1')).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Team Grün: Mitglieder zeigen' }));
        expect(screen.getByRole('region', { name: 'Mitglieder Team Grün' })).toHaveTextContent('G1');
        await userEvent.click(screen.getByRole('button', { name: 'Team Grün: Mitglieder zeigen' }));
        expect(screen.queryByRole('region', { name: 'Mitglieder Team Grün' })).not.toBeInTheDocument();
    });

    test('sieht die Buzz-Reihenfolge', () => {
        renderAs('r1', lobbyWith({ ...answerClue, stage: 'OPEN', tried: ['red'] }, { 1: ['g1', 'b1'] }));
        const queue = screen.getByRole('list', { name: 'Buzz-Reihenfolge' });
        expect(queue).toHaveTextContent(/1.*G1.*2.*B1/);
    });

    test('sieht die Frage, aber nicht die Lösung, und kann nicht werten', () => {
        renderAs('b1', lobbyWith(answerClue));
        expect(screen.getByText('Frage b500')).toBeInTheDocument();
        expect(screen.queryByText('Antwort b500')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Richtig/ })).not.toBeInTheDocument();
    });

    test('Abstauben: das andere Team buzzert, das Team am Zug nicht', async () => {
        const open = { ...answerClue, stage: 'OPEN', tried: ['red'] };
        renderAs('r1', lobbyWith(open));
        expect(screen.queryByRole('button', { name: 'BUZZ' })).not.toBeInTheDocument();
    });

    test('Buzz schreibt nur die eigene ID in buzz.{n}', async () => {
        renderAs('b1', lobbyWith({ ...answerClue, stage: 'OPEN', tried: ['red'] }));
        await userEvent.click(screen.getByRole('button', { name: 'BUZZ' }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), {
            'gameState.phase': 'PLAYING',
            'gameState.buzz.1': { __op: 'arrayUnion', values: ['b1'] },
        });
    });

    test('Team am Zug wählt ein Feld, das andere nicht', async () => {
        renderAs('b1', lobbyWith(null));
        expect(screen.getByRole('button', { name: 'Kategorie A für 100' })).toBeDisabled();
    });
});

/** tv = Fernseher-Handy (spielt bei Rot mit), mod = Moderator-Handy, b1 = Handy von Team Blau, Oma = Gast bei Blau. */
function tvLobby(clue: Record<string, unknown> | null, tv: Record<string, unknown> = {}, extra: Record<string, unknown> = {}): LobbyView {
    const base = lobbyWith(clue);
    return {
        ...base,
        players: ['tv', 'mod', 'b1'].map((id) => ({ ...players[0], id, name: id.toUpperCase(), isHost: id === 'mod' })),
        gameState: {
            ...base.gameState,
            cfg: {
                mode: 'TURNS', seconds: 30, dailyDouble: false, negative: true, moderatorId: 'mod', solo: false,
                tv: { deviceId: 'tv', steal: 'SHOUT', handOver: false, names: { tv: 'TV', b1: 'B1', 'guest-1': 'Oma', 'guest-2': 'Opa' }, ...tv },
            },
            members: { red: ['tv', 'guest-2'], blue: ['b1', 'guest-1'] },
            order: ['red', 'blue'],
            scores: { red: 0, blue: 100 },
            ...extra,
        },
    };
}
const stealClue = { ...answerClue, stage: 'OPEN', tried: ['red'] };

describe('Fernseher-Handy', () => {
    test('zeigt das Brett, ohne dass man etwas wählen kann', () => {
        renderAs('tv', tvLobby(null));
        expect(screen.getByText('Kategorie A')).toBeInTheDocument();
        expect(screen.getByText('Team Rot wählt')).toBeInTheDocument();
        expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    test.each(['ANSWER', 'OPEN'])('%s: Frage ja, Lösung nein', (stage) => {
        renderAs('tv', tvLobby({ ...answerClue, stage }));
        expect(screen.getByText('Frage b500')).toBeInTheDocument();
        expect(screen.queryByText('Antwort b500')).not.toBeInTheDocument();
    });

    test('zeigt die Lösung erst, wenn die Frage vorbei ist', () => {
        renderAs('tv', tvLobby({ ...answerClue, stage: 'REVEAL', log: [{ team: 'red', delta: -250 }] }));
        expect(screen.getByText('Antwort b500')).toBeInTheDocument();
        expect(screen.getByText('-250')).toBeInTheDocument();
    });

    test('zeigt beim Abstauben die Reihenfolge der Teams', () => {
        renderAs('tv', tvLobby(stealClue, {}, { buzz: { 1: ['blue'] } }));
        expect(screen.getByRole('list', { name: 'Buzz-Reihenfolge' })).toHaveTextContent('Team Blau');
    });

    test('zeigt den Endstand mit den Namen der Gäste', () => {
        renderAs('tv', tvLobby(null, {}, { phase: 'END' }));
        expect(screen.getByText('Endergebnis')).toBeInTheDocument();
        expect(screen.getByText('B1, Oma')).toBeInTheDocument();
    });
});

describe('Moderator-Handy am Fernseher', () => {
    test('wählt das Feld für das Team am Zug', async () => {
        renderAs('mod', tvLobby(null));
        await userEvent.click(screen.getByRole('button', { name: 'Kategorie A für 100' }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
            'gameState.clue': expect.objectContaining({ cell: '0-0', stage: 'ANSWER', team: 'red' }),
        }));
    });

    test('Taste „Teams“ zeigt alle Teams mit Gästen, auch während einer Frage', async () => {
        renderAs('mod', tvLobby(answerClue));
        await userEvent.click(screen.getByRole('button', { name: 'Teams' }));
        const teams = screen.getByRole('region', { name: 'Teams' });
        expect(teams).toHaveTextContent(/Team Rot.*TV.*Opa.*Team Blau.*B1.*Oma/);
    });

    test('Handy wird weitergegeben: Hinweis steht vor dem Antippen', () => {
        renderAs('mod', tvLobby(null, { handOver: true }));
        expect(screen.getByText(/Hat jemand aus Team Rot das Handy\?/)).toBeInTheDocument();
    });

    test('Reinrufen: nach falscher Antwort 10 s, dann antippen, wer zuerst gerufen hat', async () => {
        const before = Date.now();
        renderAs('mod', tvLobby(answerClue));
        await userEvent.click(screen.getByRole('button', { name: /Falsch/ }));
        const patch = vi.mocked(updateDoc).mock.calls[0][1] as Record<string, number | string>;
        expect(patch['gameState.clue.stage']).toBe('OPEN');
        expect(patch['gameState.clue.endsAt'] as number).toBeGreaterThanOrEqual(before + 9_000);
    });

    test('Reinrufen: Team antippen schreibt es in die Reihenfolge, das Team am Zug fehlt', async () => {
        renderAs('mod', tvLobby(stealClue));
        const who = screen.getByRole('group', { name: 'Wer war zuerst?' });
        expect(within(who).queryByRole('button', { name: /Team Rot/ })).not.toBeInTheDocument();
        await userEvent.click(within(who).getByRole('button', { name: /Team Blau/ }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), {
            'gameState.phase': 'PLAYING',
            'gameState.buzz.1': { __op: 'arrayUnion', values: ['blue'] },
        });
    });

    test('Reinrufen: das gerufene Team bekommt richtig die halben Punkte', async () => {
        renderAs('mod', tvLobby(stealClue, {}, { buzz: { 1: ['blue'] } }));
        await userEvent.click(screen.getByRole('button', { name: /Richtig/ }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
            'gameState.scores.blue': 350, 'gameState.clue.stage': 'REVEAL', 'gameState.clue.winner': 'blue',
        }));
    });

    describe('drei Teams, Blau liegt nach Ablauf des ersten Fensters falsch', () => {
        const three = (steal: string, answerBy: object | null = null) => tvLobby({ ...stealClue, endsAt: Date.now() - 5_000 }, { steal }, {
            members: { red: ['tv'], blue: ['b1'], green: ['guest-1'] }, order: ['red', 'blue', 'green'], scores: { red: 0, blue: 0, green: 0 },
            buzz: { 1: ['blue'] }, answerBy,
        });
        const lastPatch = () => vi.mocked(updateDoc).mock.lastCall![1] as Record<string, unknown>;

        test('Reinrufen: Grün hat wieder volle 10 s', async () => {
            const before = Date.now();
            renderAs('mod', three('SHOUT'));
            await userEvent.click(screen.getByRole('button', { name: /Falsch/ }));
            expect(lastPatch()).toMatchObject({ 'gameState.clue.stage': 'OPEN', 'gameState.clue.tried': ['red', 'blue'] });
            expect(lastPatch()['gameState.clue.endsAt'] as number).toBeGreaterThanOrEqual(before + 9_000);
        });

        test('Reinrufen: genauso, wenn die Antwortzeit abläuft', () => {
            const before = Date.now();
            renderAs('mod', three('SHOUT', { key: '1:blue', endsAt: Date.now() - 10_000 }));
            expect(lastPatch()['gameState.clue.stage']).toBe('OPEN');
            expect(lastPatch()['gameState.clue.endsAt'] as number).toBeGreaterThanOrEqual(before + 9_000);
        });

        test('Buzzer am Handy: das Fenster bleibt zu, die Lösung kommt', async () => {
            renderAs('mod', three('BUZZ'));
            await userEvent.click(screen.getByRole('button', { name: /Falsch/ }));
            expect(lastPatch()['gameState.clue.stage']).toBe('REVEAL');
        });
    });

    test('Reinrufen: lag auch das letzte Team falsch, kommt sofort die Lösung', async () => {
        renderAs('mod', tvLobby(stealClue, {}, { buzz: { 1: ['blue'] } }));
        await userEvent.click(screen.getByRole('button', { name: /Falsch/ }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ 'gameState.clue.stage': 'REVEAL' }));
    });

    test('Ohne Abstauben: nach falscher Antwort kommt sofort die Lösung', async () => {
        renderAs('mod', tvLobby(answerClue, { steal: 'NONE' }));
        await userEvent.click(screen.getByRole('button', { name: /Falsch/ }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
            'gameState.scores.red': -250, 'gameState.clue.stage': 'REVEAL', 'gameState.clue.winner': null,
        }));
    });
});

describe('Weitere Handys am Fernseher', () => {
    test('Buzzer am Handy: das Handy von Team Blau buzzert', async () => {
        renderAs('b1', tvLobby(stealClue, { steal: 'BUZZ' }));
        await userEvent.click(screen.getByRole('button', { name: 'BUZZ' }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
            'gameState.buzz.1': { __op: 'arrayUnion', values: ['b1'] },
        }));
    });

    test('Reinrufen: kein Buzzer auf dem Handy', () => {
        renderAs('b1', tvLobby(stealClue));
        expect(screen.queryByRole('button', { name: 'BUZZ' })).not.toBeInTheDocument();
    });

    test('dürfen kein Feld wählen, auch wenn ihr Team dran ist', () => {
        renderAs('b1', tvLobby(null, {}, { picker: 'blue' }));
        expect(screen.getByRole('button', { name: 'Kategorie A für 100' })).toBeDisabled();
    });
});

describe('Gerät fällt aus', () => {
    test('Moderator-Handy weg: der Host am Fernseher vergibt es neu, auch für „Nochmal“', async () => {
        const lobby = tvLobby(answerClue);
        lobby.players = lobby.players.filter((p) => p.id !== 'mod');
        lobby.hostId = 'tv';
        render(<JeopardyEngine lobby={lobby} user={{ uid: 'tv' }} isHost db={{}} updateLobbyStatus={vi.fn()} />);
        expect(screen.getByText(/Das Moderator-Handy fehlt/)).toBeInTheDocument();
        await userEvent.click(within(screen.getByRole('group', { name: 'Moderator-Handy' })).getByRole('button', { name: 'B1' }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), {
            'gameState.cfg.tv.deviceId': 'tv', 'gameState.cfg.moderatorId': 'b1',
            'gameState.setup.tvId': 'tv', 'gameState.setup.moderatorId': 'b1',
        });
    });

    test('Host ohne Ausfall: Auswahl erst nach Antippen, Abstauben umstellbar', async () => {
        renderAs('mod', tvLobby(answerClue));
        expect(screen.queryByRole('group', { name: 'Fernseher-Handy' })).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Geräte ändern' }));
        await userEvent.click(screen.getByRole('button', { name: 'Ohne Abstauben' }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), {
            'gameState.cfg.tv.steal': 'NONE', 'gameState.setup.steal': 'NONE',
        });
    });
});

describe('Start am Fernseher', () => {
    const setupLobby = (setup: Record<string, unknown>): LobbyView => ({ ...tvLobby(null), gameState: { phase: 'SETUP', setup } });
    const roster = [
        { key: 'guest-1', name: 'Oma', userId: null },
        { key: 'tv', name: 'TV', userId: 'tv' },
        { key: 'mod', name: 'MOD', userId: 'mod' },
    ];

    test('ohne gewählte Geräte lässt sich nicht starten', () => {
        renderAs('mod', setupLobby({ tv: true }));
        expect(screen.getByRole('button', { name: /Spiel starten/ })).toBeDisabled();
        expect(screen.getByText('Wähle ein Fernseher-Handy und ein Moderator-Handy.')).toBeInTheDocument();
        expect(screen.queryByText('Daily Double')).not.toBeInTheDocument();
    });

    test('Gast spielt mit, der feste Moderator nicht, gespielt wird in der Reihenfolge der Liste', async () => {
        renderAs('mod', setupLobby({ tv: true, tvId: 'tv', moderatorId: 'mod', roster }));
        await userEvent.click(screen.getByRole('button', { name: /Spiel starten/ }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), {
            gameState: expect.objectContaining({
                order: ['guest-1', 'tv'],
                members: { 'guest-1': ['guest-1'], tv: ['tv'] },
                cfg: expect.objectContaining({
                    moderatorId: 'mod', solo: true, dailyDouble: false,
                    tv: { deviceId: 'tv', steal: 'SHOUT', handOver: false, names: { 'guest-1': 'Oma', tv: 'TV' } },
                }),
            }),
        });
    });

    test('Buzzer am Handy ist gesperrt, solange jemand kein Handy hat', () => {
        renderAs('mod', setupLobby({ tv: true, tvId: 'tv', moderatorId: 'mod', roster, steal: 'BUZZ' }));
        expect(screen.getByRole('button', { name: /Spiel starten/ })).toBeDisabled();
        expect(screen.getAllByText(/Noch kein Handy zum Buzzern: Oma, TV/).length).toBeGreaterThan(0);
    });
});

test('merkt sich jede gezeigte Frage auf dem Gerät', () => {
    renderAs('b1', lobbyWith(answerClue));
    expect(JSON.parse(localStorage.getItem('jeopardy-seen-v1')!)).toEqual(['b500']);
});

test('ein neues Spiel zieht Fragen, die auf diesem Gerät noch nicht dran waren', async () => {
    const seen = ['a', 'b', 'c', 'd', 'e'].map((id) => `${id}100`);
    localStorage.setItem('jeopardy-seen-v1', JSON.stringify(seen));
    renderAs('mod', { ...lobbyWith(null), gameState: { phase: 'SETUP', setup: { moderatorId: 'mod' } } });
    await userEvent.click(screen.getByRole('button', { name: /Spiel starten/ }));
    const { gameState } = vi.mocked(updateDoc).mock.lastCall![1] as { gameState: { board: { ids: string[][] } } };
    expect(gameState.board.ids.map((ids) => ids[0]).sort()).toEqual(seen.map((id) => `${id}x`));
});

describe('Randfälle Moderator- und Fernseher-Handy', () => {
    test('Reinrufen vertippt: Eintrag lässt sich zurücknehmen, das Fenster startet neu', async () => {
        const before = Date.now();
        renderAs('mod', tvLobby(stealClue, {}, { buzz: { 1: ['blue'] } }));
        await userEvent.click(screen.getByRole('button', { name: 'Team Blau zurücknehmen' }));
        const patch = vi.mocked(updateDoc).mock.lastCall![1] as Record<string, unknown>;
        expect(patch['gameState.buzz.1']).toEqual([]);
        expect(patch['gameState.clue.endsAt'] as number).toBeGreaterThanOrEqual(before + 9_000);
    });

    test('wer schon gewertet ist, lässt sich nicht mehr zurücknehmen', () => {
        renderAs('mod', tvLobby({ ...stealClue, tried: ['red', 'blue'] }, {}, { buzz: { 1: ['blue'] } }));
        expect(screen.queryByRole('button', { name: /zurücknehmen/ })).not.toBeInTheDocument();
    });

    test('zwei Handys eines Teams buzzern: der Fernseher zeigt das Team nur einmal', () => {
        const lobby = tvLobby(stealClue, { steal: 'BUZZ' }, { members: { red: ['tv'], blue: ['b1', 'b2'] }, buzz: { 1: ['b1', 'b2'] } });
        renderAs('tv', lobby);
        expect(within(screen.getByRole('list', { name: 'Buzz-Reihenfolge' })).getAllByRole('listitem')).toHaveLength(1);
    });

    test('Buzzer-Handy eines Teams fällt aus: der Moderator kann das Team eintragen', async () => {
        const lobby = tvLobby(stealClue, { steal: 'BUZZ' });
        lobby.players = lobby.players.filter((p) => p.id !== 'b1');
        renderAs('mod', lobby);
        await userEvent.click(within(screen.getByRole('group', { name: 'Wer war zuerst?' })).getByRole('button', { name: 'Team Blau' }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
            'gameState.buzz.1': { __op: 'arrayUnion', values: ['blue'] },
        }));
    });

    test('Buzzer am Handy: hat jedes Team ein Handy, trägt der Moderator niemanden ein', () => {
        renderAs('mod', tvLobby(stealClue, { steal: 'BUZZ' }));
        expect(screen.queryByRole('group', { name: 'Wer war zuerst?' })).not.toBeInTheDocument();
    });

    test('Fester Moderator fällt aus, ein Mitspieler übernimmt: Hinweis zum Weitergeben', () => {
        const lobby = tvLobby(null, {}, { picker: 'blue' });
        lobby.gameState.cfg = { ...(lobby.gameState.cfg as object), moderatorId: 'b1' };
        renderAs('b1', lobby);
        expect(screen.getByText(/Hat jemand aus Team Blau das Handy\?/)).toBeInTheDocument();
    });

    test('Fernseher-Handy weg: die Frage danach steht beim Host ganz oben, vor dem Brett', () => {
        const lobby = tvLobby(null);
        lobby.players = lobby.players.filter((p) => p.id !== 'tv');
        renderAs('mod', lobby);
        const prompt = screen.getByText(/Das Fernseher-Handy fehlt/);
        const cell = screen.getByRole('button', { name: 'Kategorie A für 100' });
        expect(prompt.compareDocumentPosition(cell) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    test('zwei Einzelspieler, Handy wandert: kein Abstauben, der andere kennt die Lösung', async () => {
        const lobby = tvLobby({ ...answerClue, team: 'tv' }, { handOver: true }, { members: { tv: ['tv'], mod: ['mod'] }, order: ['tv', 'mod'], scores: { tv: 0, mod: 0 }, picker: 'tv' });
        lobby.gameState.cfg = { ...(lobby.gameState.cfg as object), solo: true };
        renderAs('mod', lobby);
        await userEvent.click(screen.getByRole('button', { name: /Falsch/ }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ 'gameState.clue.stage': 'REVEAL' }));
    });
});

describe('Abstauben: 8 Sekunden zum Antworten, mit und ohne Fernseher', () => {
    const queue = { 1: ['b1', 'g1'] };
    /** Ohne Fernseher; Blau hat gebuzzert, `left` ms bleiben zum Antworten. */
    const stealing = (left: number, cfg: Record<string, unknown> = {}) => {
        const lobby = lobbyWith({ ...stealClue, endsAt: Date.now() - 5_000 }, queue);
        lobby.gameState.cfg = { ...(lobby.gameState.cfg as object), ...cfg };
        lobby.gameState.answerBy = { key: '1:blue', endsAt: Date.now() + left };
        return lobby;
    };

    test('der Wertende startet die Uhr, sobald jemand gebuzzert hat', () => {
        const before = Date.now();
        renderAs('mod', lobbyWith(stealClue, queue));
        const patch = vi.mocked(updateDoc).mock.calls[0][1] as Record<string, { key: string; endsAt: number }>;
        expect(patch['gameState.answerBy'].key).toBe('1:blue');
        expect(patch['gameState.answerBy'].endsAt - before).toBeGreaterThanOrEqual(7_900);
        expect(patch['gameState.answerBy'].endsAt - before).toBeLessThan(9_000);
    });

    test('beim Reinrufen am Fernseher genauso', () => {
        renderAs('mod', tvLobby(stealClue, {}, { buzz: { 1: ['blue'] } }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
            'gameState.answerBy': expect.objectContaining({ key: '1:blue' }),
        }));
    });

    test('nur der Wertende startet sie, und nur einmal', () => {
        renderAs('r1', lobbyWith(stealClue, queue));
        renderAs('mod', stealing(6_000));
        expect(updateDoc).not.toHaveBeenCalled();
    });

    test('alle sehen die Restzeit', () => {
        renderAs('b1', stealing(6_500));
        expect(screen.getByText('7 s')).toBeInTheDocument();
    });

    test('Zeit um: falsch, das nächste Team in der Reihenfolge ist dran', () => {
        renderAs('mod', stealing(-10_000));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
            'gameState.scores.blue': -150, 'gameState.clue.tried': ['red', 'blue'], 'gameState.clue.stage': 'OPEN',
        }));
    });

    test('knapp rechtzeitig geantwortet: der Wertende darf kurz danach noch „Richtig“ tippen', async () => {
        renderAs('mod', stealing(-4_000));
        await userEvent.click(screen.getByRole('button', { name: /Richtig/ }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
            'gameState.scores.blue': 350, 'gameState.clue.stage': 'REVEAL',
        }));
    });

    test('Modus „Buzzer“ bleibt ohne diese Uhr', () => {
        renderAs('mod', stealing(-10_000, { mode: 'BUZZER' }));
        expect(updateDoc).not.toHaveBeenCalled();
    });

    test('Reinrufen zurücknehmen löscht die Uhr', async () => {
        renderAs('mod', tvLobby(stealClue, {}, { buzz: { 1: ['blue'] }, answerBy: { key: '1:blue', endsAt: Date.now() + 5_000 } }));
        await userEvent.click(screen.getByRole('button', { name: 'Team Blau zurücknehmen' }));
        expect(updateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ 'gameState.answerBy': null }));
    });
});
