// Regeln des Einstellungsbildschirms von Jeopardy, mit und ohne Fernseher. Der Start am Fernseher mit Gästeliste
// und die Buzzer-Sperre stehen in JeopardyEngine.test.tsx.
import { describe, expect, test, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { button, buttons, field, fill, renderSetup, tap } from '../test/renderSetup';
import JeopardyEngine from './JeopardyEngine';

vi.mock('../lib/firestoreBridge', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../lib/firestoreBridge')>()),
    updateDoc: vi.fn(),
}));
vi.mock('./jeopardyCatalog', () => ({
    CATEGORIES: ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({
        id: `kat-${id}`,
        name: `Kategorie ${id.toUpperCase()}`,
        questions: [100, 200, 300, 400, 500].map((points) => ({ id: `${id}${points}`, points, question: `Frage ${id}${points}`, answer: 'x' })),
    })),
}));

const open = (options: Parameters<typeof renderSetup>[1]) => renderSetup(JeopardyEngine, options);
const TWO = { red: ['a', 'b'], blue: ['c', 'd'] };
const seconds = () => field(/Eigene Zeit/);
const inGroup = (group: string, name: string) => within(screen.getByRole('group', { name: group })).getByRole('button', { name });
const membersOf = (state: Record<string, unknown> | null) => Object.values(state!.members as Record<string, string[]>).flat().sort();

describe('Wer spielt mit?', () => {
    test('allein kein Start', async () => {
        await open({ players: 1 }).expectBlocked(/mindestens 2/);
    });

    test('zu zweit, Standardwerte: jeder für sich, der Reihe nach, alle Kategorien', async () => {
        const state = await open({ players: 2 }).start();
        expect(state).toMatchObject({ phase: 'PLAYING', members: { a: ['a'], b: ['b'] }, scores: { a: 0, b: 0 }, used: {}, clue: null, n: 0 });
        expect(state!.cfg).toEqual({ mode: 'TURNS', seconds: 30, dailyDouble: true, negative: true, moderatorId: null, solo: true });
        const { cats, dd } = state!.board as { cats: string[]; dd: string | null };
        expect(new Set(cats).size).toBe(5);
        expect(dd).not.toBeNull();
        expect(state!.picker).toBe((state!.order as string[])[0]);
    });

    test('der Moderator spielt nicht mit und zählt nicht als Spieler', async () => {
        const game = open({ players: 2 });
        await tap('Ben');
        await game.expectBlocked(/mindestens 2/);
        game.setPlayers(3);
        const state = await game.start();
        expect(state!.cfg).toMatchObject({ moderatorId: 'b' });
        expect(membersOf(state)).toEqual(['a', 'c']);
        await tap('Keiner');
        expect(membersOf(await game.start())).toEqual(['a', 'b', 'c']);
    });
});

describe('Teams', () => {
    test('erst ab 4 Mitspielern, der Moderator zählt nicht', async () => {
        const setup = { play: 'TEAMS', teams: TWO };
        const game = open({ players: 4, setup });
        expect(buttons('Teams')).toHaveLength(1);
        expect(await game.start()).toMatchObject({ members: TWO, cfg: { solo: false } });
        game.setPlayers(3);
        expect(buttons('Teams')).toHaveLength(0);
        expect(await game.start()).toMatchObject({ members: { a: ['a'], b: ['b'], c: ['c'] }, cfg: { solo: true } });
    });

    test('mit Moderator braucht es 5', async () => {
        const game = open({ players: 4, setup: { play: 'TEAMS', moderatorId: 'a' } });
        expect(buttons('Teams')).toHaveLength(0);
        game.setPlayers(5);
        expect(buttons('Teams')).toHaveLength(1);
        await tap('Neu mischen');
        expect(membersOf(await game.start())).toEqual(['b', 'c', 'd', 'e']);
    });

    test('erst einteilen, dann starten, mindestens 2 pro Team', async () => {
        const game = open({ players: 4 });
        await tap('Teams');
        await game.expectBlocked(/nicht in einem Team.*Anna, Ben, Cem, Dana/);
        await tap('Neu mischen');
        const state = await game.start();
        expect(membersOf(state)).toEqual(['a', 'b', 'c', 'd']);
        expect(Object.keys(state!.members).sort()).toEqual([...(state!.order as string[])].sort());
    });

    test('ein Team mit nur einer Person sperrt den Start', async () => {
        await open({ players: 4, setup: { play: 'TEAMS', teams: { red: ['a', 'b', 'c'], blue: ['d'] } } }).expectBlocked(/mindestens 2 Personen/);
    });
});

describe('Regeln', () => {
    test('Modus „Buzzer“: Minuspunkte und Daily Double lassen sich abschalten', async () => {
        const game = open({ players: 2 });
        expect(buttons('Aus')).toHaveLength(2); // Fernseher, Daily Double
        await tap('Buzzer');
        expect(buttons('Aus')).toHaveLength(3); // dazu Minuspunkte
        for (const off of buttons('Aus')) await userEvent.click(off);
        const state = await game.start();
        expect(state!.cfg).toMatchObject({ mode: 'BUZZER', negative: false, dailyDouble: false });
        expect(state!.board).toMatchObject({ dd: null });
        await tap('Der Reihe nach');
        expect((await game.start())!.cfg).toMatchObject({ mode: 'TURNS' });
    });

    test('unter 5 Kategorien kein Start, abgewählte kommen nicht aufs Brett', async () => {
        const game = open({ players: 2 });
        await tap('Kategorie C');
        const { cats } = (await game.start())!.board as { cats: string[] };
        expect([...cats].sort()).toEqual(['kat-a', 'kat-b', 'kat-d', 'kat-e', 'kat-f']);
        await tap('Kategorie A');
        expect(button(/^Spiel starten/)).toBeDisabled();
        expect(document.body).toHaveTextContent(/mindestens 5/);
    });

    test.each([['500', 300], ['2', 5], ['45', 45]])('Antwortzeit %s wird zu %i, auch beim Start direkt aus dem Feld heraus', async (typed, expected) => {
        const game = open({ players: 2 });
        await fill(seconds(), typed);
        expect((await game.start())!.cfg).toMatchObject({ seconds: expected });
    });
});

describe('Auf Fernseher spielen', () => {
    const TV = { tv: true, tvId: 'a', moderatorId: 'b' };
    const guests = (count: number) => Array.from({ length: count }, (_, i) => ({ key: `guest-${i}`, name: `Gast ${i}`, userId: null }));
    const member = (id: string, name: string) => ({ key: id, name, userId: id });

    test('einschalten: Modus und Daily Double stehen nicht zur Wahl, ausschalten holt die alten Werte zurück', async () => {
        const game = open({ players: 3, setup: { mode: 'BUZZER', tvId: 'a', moderatorId: 'b' } });
        await userEvent.click(inGroup('Auf Fernseher spielen', 'An'));
        expect(buttons('Buzzer')).toHaveLength(0);
        expect(buttons('Aus')).toHaveLength(1);
        const tv = await game.start();
        expect(tv!.cfg).toMatchObject({ mode: 'TURNS', dailyDouble: false, tv: { deviceId: 'a', steal: 'SHOUT', handOver: false } });
        expect(tv!.board).toMatchObject({ dd: null });
        await userEvent.click(inGroup('Auf Fernseher spielen', 'Aus'));
        const normal = (await game.start())!.cfg as object;
        expect(normal).toMatchObject({ mode: 'BUZZER', dailyDouble: true });
        expect(normal).not.toHaveProperty('tv');
    });

    test('zwei verschiedene Handys: wer das der anderen Rolle wählt, tauscht', async () => {
        const game = open({ players: 3, setup: { tv: true } });
        await userEvent.click(inGroup('Fernseher-Handy', 'Anna'));
        await game.expectBlocked(/Moderator-Handy/);
        await userEvent.click(inGroup('Moderator-Handy', 'Ben'));
        expect(game.saved()).toMatchObject({ tvId: 'a', moderatorId: 'b' });
        await userEvent.click(inGroup('Moderator-Handy', 'Anna'));
        expect((await game.start())!.cfg).toMatchObject({ moderatorId: 'a', tv: { deviceId: 'b' } });
    });

    test('mit einem einzigen Handy geht es nicht, auch nicht mit Gästen', async () => {
        const game = open({ players: 1, setup: { tv: true, roster: [member('a', 'Anna'), ...guests(3)] } });
        await userEvent.click(inGroup('Fernseher-Handy', 'Anna'));
        await userEvent.click(inGroup('Moderator-Handy', 'Anna'));
        await game.expectBlocked(/Fernseher-Handy und/);
    });

    test('verlässt das Moderator-Handy die Lobby, ist der Start gesperrt', async () => {
        const game = open({ players: 3, setup: { tv: true, tvId: 'a', moderatorId: 'c' } });
        game.setPlayers(2);
        await game.expectBlocked(/Moderator-Handy/);
    });

    test('Moderation: fester Moderator spielt nicht mit, bei „Handy wird weitergegeben“ schon', async () => {
        const game = open({ players: 2, setup: TV });
        await game.expectBlocked(/mindestens 2/);
        await tap('Handy wird weitergegeben');
        const state = await game.start();
        expect(membersOf(state)).toEqual(['a', 'b']);
        expect(state!.cfg).toMatchObject({ moderatorId: 'b', tv: { handOver: true } });
        await tap('Fester Moderator');
        expect(button(/^Spiel starten/)).toBeDisabled();
    });

    test('Gast hinzufügen: er zählt als Mitspieler, sein Name ist höchstens 20 Zeichen lang', async () => {
        const game = open({ players: 2, setup: TV });
        await fill(field(/^Name/), 'Oma Hildegard aus Wuppertal{Enter}');
        const state = await game.start();
        const guest = (state!.order as string[])[0] === 'a' ? (state!.order as string[])[1] : (state!.order as string[])[0];
        expect(guest).toMatch(/^guest-/);
        expect((state!.cfg as { tv: { names: object } }).tv.names).toEqual({ a: 'Anna', [guest]: 'Oma Hildegard aus Wu' });
    });

    test('mit Gästen reicht es auch bei zwei Handys für Teams', async () => {
        const game = open({ players: 2, setup: { ...TV, roster: [member('a', 'Anna'), member('b', 'Ben'), ...guests(3)] } });
        await tap('Teams', 'Neu mischen');
        const state = await game.start();
        expect(state!.cfg).toMatchObject({ solo: false });
        expect(membersOf(state)).toEqual(['a', 'guest-0', 'guest-1', 'guest-2']);
    });

    test('höchstens 20 Mitspieler', async () => {
        const game = open({ players: 2, setup: { ...TV, roster: [member('a', 'Anna'), ...guests(19)] } });
        await fill(field(/^Name/), 'Oma{Enter}');
        expect(membersOf(await game.start())).toHaveLength(20);
    });

    test('Mitspieler herausnehmen und zurückholen, der feste Moderator bleibt dabei gespeichert', async () => {
        const game = open({ players: 4, setup: TV });
        await userEvent.click(buttons(/spielt nicht mit$/)[1]);
        expect(membersOf(await game.start())).toEqual(['a', 'd']);
        const devices = [inGroup('Fernseher-Handy', 'Cem'), inGroup('Moderator-Handy', 'Cem')];
        const back = buttons('Cem').find((b) => !devices.includes(b))!;
        await userEvent.click(back);
        expect((await game.start())!.order).toEqual(['a', 'd', 'c']);
        await tap('Handy wird weitergegeben');
        expect(membersOf(await game.start())).toEqual(['a', 'b', 'c', 'd']);
    });

    test('Reihenfolge ändern: in dieser Reihenfolge sind die Einzelspieler dran', async () => {
        const game = open({ players: 4, setup: TV });
        await userEvent.click(buttons(/nach unten$/)[0]);
        expect(await game.start()).toMatchObject({ order: ['c', 'a', 'd'], picker: 'c' });
    });

    test('Abstauben: jede Auswahl gilt, Buzzer am Handy geht, wenn jedes Team ein freies Handy hat', async () => {
        const teams = { red: ['a', 'c'], blue: ['d', 'e'] };
        const game = open({ players: 5, setup: { ...TV, play: 'TEAMS', teams } });
        await tap('Ohne Abstauben');
        expect((await game.start())!.cfg).toMatchObject({ tv: { steal: 'NONE' } });
        await tap('Buzzer am Handy');
        expect((await game.start())!.cfg).toMatchObject({ tv: { steal: 'BUZZ' } });
        await tap('Reinrufen');
        expect((await game.start())!.cfg).toMatchObject({ tv: { steal: 'SHOUT' } });
    });

    test('wer nach der ersten Änderung an der Liste dazukommt, spielt mit, wer herausgenommen wurde, nicht', async () => {
        const game = open({ players: 4, setup: TV });
        await userEvent.click(buttons(/spielt nicht mit$/)[1]); // Cem
        game.setPlayers(5);
        expect((await game.start())!.order).toEqual(['a', 'd', 'e']);
    });

    test('wer die Lobby verlässt, spielt nicht weiter mit, Gäste schon', async () => {
        const game = open({ players: 4, setup: TV });
        await fill(field(/^Name/), 'Oma{Enter}');
        game.setPlayers(3);
        const { order } = (await game.start())! as unknown as { order: string[] };
        expect(order).toEqual(['a', 'c', expect.stringMatching(/^guest-/)]);
    });

    test('zu zweit mit wanderndem Handy gibt es kein Abstauben: keine Auswahl ohne Wirkung, keine Sperre', async () => {
        const game = open({ players: 2, setup: { ...TV, handOver: true, steal: 'BUZZ' } });
        expect(buttons('Reinrufen')).toHaveLength(0);
        expect(document.body).toHaveTextContent(/Zu zweit.*kein Abstauben/);
        expect(await game.start()).not.toBeNull();
        game.setPlayers(3);
        expect(buttons('Reinrufen')).toHaveLength(1);
    });

    test('ohne Fernseher spielen die Gäste nicht mit', async () => {
        const game = open({ players: 3, setup: { ...TV, roster: [member('a', 'Anna'), ...guests(2)] } });
        await userEvent.click(inGroup('Auf Fernseher spielen', 'Aus'));
        expect(membersOf(await game.start())).toEqual(['a', 'c']);
    });
});

describe('Mitspieler können nichts ändern und nicht starten', () => {
    test('ohne Fernseher', async () => {
        await open({ players: 5, setup: { mode: 'BUZZER', play: 'TEAMS', teams: TWO, moderatorId: 'e' }, as: 'b' }).expectReadOnly();
    });
    test('mit Fernseher', async () => {
        await open({ players: 3, setup: { tv: true, tvId: 'a', moderatorId: 'b' }, as: 'b' }).expectReadOnly();
    });
});

test('Fernseher- und Moderator-Handy können nicht dasselbe sein', async () => {
    // So entsteht es: Geräte wählen, Fernseher aus, das Fernseher-Handy zum Moderator machen, Fernseher wieder an.
    await open({ players: 4, setup: { tv: true, tvId: 'a', moderatorId: 'a', handOver: true } }).expectBlocked(/Fernseher-Handy und ein Moderator-Handy/);
});

test('Antwortzeit geleert und verlassen: der alte Wert bleibt', async () => {
    const game = open({ players: 2, setup: { seconds: 45 } });
    const input = seconds();
    await userEvent.clear(input);
    await userEvent.tab();
    expect(game.saved().seconds).toBe(45);
    expect(input).toHaveValue('45');
});
