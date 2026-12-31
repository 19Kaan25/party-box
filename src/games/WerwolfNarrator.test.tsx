// Der Erzähler tippt sich mit einem kleinen Halter durch Nacht und Tag. Kein Netzwerk.
import { useState } from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import WerwolfNarrator from './WerwolfNarrator';
import { newGame, type Game, type Role, type Rules } from './werwolfLogic';

const RULES: Rules = { witchSelfHeal: true };
const ROLES: Record<string, Role> = { Wolf: 'WERWOLF', Susi: 'SEHERIN', Hexe: 'HEXE', Jan: 'JAEGER', Vera: 'DORFBEWOHNER', Theo: 'DORFBEWOHNER' };

function Holder({ roles, from, phones, rules }: { roles: Record<string, Role>; from?: Partial<Game>; phones?: boolean; rules?: Partial<Rules> }) {
    const [game, setGame] = useState(() => ({ ...newGame(Object.fromEntries(
        Object.entries(roles).map(([k, role]) => [k, { role, alive: true, inLove: false, deathReason: null }]),
    )), ...from }));
    if (game.over) return <p>Sieger: {game.winner}</p>;
    return <WerwolfNarrator actors={Object.keys(roles).map((k) => ({ key: k, name: k }))} game={game} rules={{ ...RULES, ...rules }} onGame={setGame} phones={phones} />;
}
const tap = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
/** Einführung überspringen, alle schlafen ein. */
const sleep = async () => { await tap('Überspringen'); await tap('Alle schlafen'); };
const DAY = { isDay: true, stepIndex: 1 };

test('eine ganze Nacht: jeder Schritt sagt, was man vorliest und tippt', async () => {
    render(<Holder roles={ROLES} />);
    await tap('Überspringen');
    expect(screen.getByText(/Es wird Nacht/)).toBeInTheDocument();
    await tap('Alle schlafen');
    expect(screen.getByText(/Seherin, wach auf/)).toBeInTheDocument();
    expect(screen.getByText('Daumen hoch heißt Werwolf, Daumen runter heißt kein Werwolf.')).toBeInTheDocument();
    await tap('Wolf');
    expect(screen.getByText('Werwolf')).toBeInTheDocument();          // sofort das Ergebnis, ohne Bestätigen
    expect(screen.getByText('👍 Daumen hoch: Werwolf')).toBeInTheDocument();
    await tap('Weiter');

    expect(screen.getByText('Werwolf, wach auf.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Erst antippen' })).toBeDisabled();
    await tap('Vera');
    await tap('Vera ist das Opfer');

    expect(screen.getByText('Werwolf, schlaf ein.')).toBeInTheDocument();
    expect(screen.getByText(/Hexe, wach auf/)).toBeInTheDocument();
    await tap('Vera retten');
    await tap('Weiter');
    expect(screen.getByText(/Niemand ist gestorben/)).toBeInTheDocument();
});

test('Zurück nimmt den letzten Tipp zurück', async () => {
    render(<Holder roles={ROLES} />);
    expect(screen.queryByRole('button', { name: 'Zurück' })).not.toBeInTheDocument();
    await sleep();
    await tap('Wolf');
    await tap('Zurück');
    expect(screen.getByRole('button', { name: 'Vera' })).toBeInTheDocument();
    expect(screen.queryByText(/👍/)).not.toBeInTheDocument();
});

test('Hexe vergiftet: Gift öffnet die Auswahl, wer schon Opfer ist, steht nicht zur Wahl', async () => {
    render(<Holder roles={ROLES} />);
    await sleep();
    await tap('Theo'); await tap('Weiter');
    await tap('Vera'); await tap('Vera ist das Opfer');
    await tap('Gift einsetzen');
    expect(screen.queryByRole('button', { name: 'Vera' })).not.toBeInTheDocument();
    await tap('Theo'); await tap('Theo vergiften');
    await tap('Weiter');
    expect(screen.getByText('Vera ist gestorben. Rolle: Dorfbewohner.')).toBeInTheDocument();
    expect(screen.getByText('Theo ist gestorben. Rolle: Dorfbewohner.')).toBeInTheDocument();
});

test('Abstimmung trifft den Jäger: Ansage, Schuss, Ansage, dann erst die Nacht', async () => {
    render(<Holder roles={{ ...ROLES, Uwe: 'DORFBEWOHNER', Ida: 'DORFBEWOHNER' }} />);
    await sleep();
    await tap('Theo'); await tap('Weiter');
    await tap('Kein Opfer'); await tap('Weiter');
    await tap('Zur Abstimmung');
    await tap('Jan'); await tap('Jan hängen');
    expect(screen.getByText('Jan wird gehängt. Rolle: Jäger.')).toBeInTheDocument();
    await tap('Weiter');
    expect(screen.getByText(/Jäger, wen nimmst du mit/)).toBeInTheDocument();
    await tap('Theo'); await tap('Theo erschießen');
    expect(screen.getByText('Theo wird erschossen. Rolle: Dorfbewohner.')).toBeInTheDocument();
    expect(screen.getByText('Tag 1')).toBeInTheDocument();
    await tap('Zurück'); await tap('Uwe'); await tap('Uwe erschießen');
    expect(screen.getByText('Uwe wird erschossen. Rolle: Dorfbewohner.')).toBeInTheDocument();
    await tap('Weiter');
    expect(screen.getByText('Nacht 2')).toBeInTheDocument();
    expect(screen.getByText('Es wird Nacht.')).toBeInTheDocument();
});

test('Jäger stirbt nachts: Erst wachen alle auf und hören, wer tot ist, dann schießt er', async () => {
    render(<Holder roles={{ Wolf: 'WERWOLF', Jan: 'JAEGER', Vera: 'DORFBEWOHNER', Theo: 'DORFBEWOHNER', Uwe: 'DORFBEWOHNER' }} />);
    await sleep();
    await tap('Jan'); await tap('Jan ist das Opfer');
    expect(screen.getByText('Werwolf, schlaf ein.')).toBeInTheDocument();   // auch ohne Hexe
    expect(screen.getByText('Es wird Tag. Alle wachen auf.')).toBeInTheDocument();
    expect(screen.getByText('Jan ist gestorben. Rolle: Jäger.')).toBeInTheDocument();
    expect(screen.queryByText(/wen nimmst du mit/)).not.toBeInTheDocument();
    await tap('Weiter');
    expect(screen.getByText(/Jäger, wen nimmst du mit/)).toBeInTheDocument();
    await tap('Vera'); await tap('Vera erschießen');
    expect(screen.queryByText(/Alle wachen auf/)).not.toBeInTheDocument();
    await tap('Zur Abstimmung');
    expect(screen.getByText(/Wen wollt ihr hängen/)).toBeInTheDocument();
});

test('das letzte Opfer wird angesagt, und ein Fehltipp lässt sich auch dann noch zurücknehmen', async () => {
    render(<Holder roles={ROLES} />);
    await sleep();
    await tap('Theo'); await tap('Weiter');
    await tap('Kein Opfer'); await tap('Weiter');
    await tap('Zur Abstimmung');
    await tap('Wolf'); await tap('Wolf hängen');
    expect(screen.getByText('Wolf wird gehängt. Rolle: Werwolf.')).toBeInTheDocument();
    expect(screen.getByText('Das Dorf gewinnt!')).toBeInTheDocument();
    await tap('Zurück');
    await tap('Vera'); await tap('Vera hängen');
    expect(screen.queryByText('Das Dorf gewinnt!')).not.toBeInTheDocument();
    await tap('Zurück');
    await tap('Wolf'); await tap('Wolf hängen');
    await tap('Ergebnis zeigen');
    expect(screen.getByText('Sieger: DORF')).toBeInTheDocument();
});

test('der Text der Hexe ist jede Nacht gleich, auch wenn ein Trank leer ist', async () => {
    render(<Holder roles={{ ...ROLES, Uwe: 'DORFBEWOHNER', Ida: 'DORFBEWOHNER' }} />);
    const spoken = () => screen.getByRole('region', { name: 'Vorlesen' }).textContent;
    const toWitch = async () => {
        await tap('Alle schlafen');
        await tap('Uwe'); await tap('Weiter');
        await tap('Vera'); await tap('Vera ist das Opfer');
    };
    await tap('Überspringen');
    await toWitch();
    const before = spoken();
    await tap('Vera retten');
    expect(spoken()).toBe(before);
    await tap('Weiter');
    await tap('Zur Abstimmung');
    await tap('Niemand wird gehängt');
    await toWitch();
    expect(spoken()).toBe(before);
    expect(screen.getByText(/Heiltrank ist leer/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Vera retten' })).not.toBeInTheDocument();
});

test('„Rollen“ zeigt alle und korrigiert, ein Sieg wird angesagt und lässt sich zurücknehmen', async () => {
    render(<Holder roles={ROLES} />);
    await tap('Rollen');
    expect(screen.getByRole('dialog', { name: 'Alle Rollen' })).toHaveTextContent(/Wolf.*Werwolf/);
    await tap('Wolf: tot');
    expect(screen.getByText('Das Dorf gewinnt!')).toBeInTheDocument();
    await tap('Wolf: lebt wieder');
    expect(screen.queryByText('Das Dorf gewinnt!')).not.toBeInTheDocument();
    await tap('Wolf: tot');
    await tap('Schließen');
    await tap('Ergebnis zeigen');
    expect(screen.getByText('Sieger: DORF')).toBeInTheDocument();
});

test('Einführung vor Nacht 1: erst der Ablauf, dann nur die Rollen, die im Spiel sind', async () => {
    render(<Holder roles={{ ...ROLES, Uwe: 'WERWOLF' }} phones />);
    expect(screen.getByText(/Nachts schlafen alle/)).toBeInTheDocument();
    await tap('Rollen erklären');
    expect(screen.getByText('Diese Rollen sind im Spiel:')).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Rollen im Spiel' });
    expect(within(list).getByText('2 × Werwolf')).toBeInTheDocument();
    expect(within(list).getByText('Hexe')).toBeInTheDocument();
    expect(within(list).queryByText('Amor')).not.toBeInTheDocument();
    await tap('Weiter');
    expect(screen.getByText(/Schaut euch jetzt eure Rolle an/)).toBeInTheDocument();
    expect(screen.getByText(/Legt die Handys verdeckt hin/)).toBeInTheDocument();
});

test('hat jemand die Rolle vergessen, zeigt der Erzähler nur diese eine Karte', async () => {
    render(<Holder roles={ROLES} />);
    await tap('Rollen');
    await tap('Karte von Susi zeigen');
    const dialog = within(screen.getByRole('dialog', { name: 'Rolle von Susi' }));
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(dialog.queryByText('Seherin')).not.toBeInTheDocument();
    const card = dialog.getByRole('button', { name: /^Rolle von Susi/ });
    fireEvent.pointerDown(card);
    expect(dialog.getByText('Seherin')).toBeInTheDocument();
    fireEvent.pointerUp(card);
    expect(dialog.queryByText('Seherin')).not.toBeInTheDocument();
    await tap('Fertig');
    expect(screen.getByRole('dialog', { name: 'Alle Rollen' })).toBeInTheDocument();
});

describe('Timer zur Orientierung', () => {
    afterEach(() => { vi.useRealTimers(); });
    const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
    const wait = (s: number) => act(() => { vi.advanceTimersByTime(s * 1000); });
    const left = () => screen.getByRole('timer').textContent;

    test('30 Sekunden starten, ablaufen lassen, neu starten, abbrechen; die Abstimmung bleibt immer offen', () => {
        vi.useFakeTimers();
        render(<Holder roles={ROLES} from={DAY} />);
        expect(screen.queryByRole('timer')).not.toBeInTheDocument();
        click('Timer stellen');
        click('30 s');
        click('Timer starten');
        expect(left()).toBe('0:30');
        wait(10);
        expect(left()).toBe('0:20');
        wait(25);
        expect(left()).toBe('Zeit ist um');
        fireEvent.click(screen.getByRole('button', { name: 'Vera' }));
        expect(screen.getByRole('button', { name: 'Vera hängen' })).toBeEnabled();
        click('Neu starten');
        expect(left()).toBe('0:30');
        click('Timer beenden');
        expect(screen.queryByRole('timer')).not.toBeInTheDocument();
    });

    test('eigene Dauer', () => {
        vi.useFakeTimers();
        render(<Holder roles={ROLES} from={DAY} />);
        click('Timer stellen');
        fireEvent.change(screen.getByRole('textbox', { name: /Eigene Zeit/ }), { target: { value: '95' } });
        click('Timer starten');
        expect(left()).toBe('1:35');
    });
});

describe('neue Rollen beim Erzählen', () => {
    test('Günstling, Leibwächter und Rabe: Schutz wirkt, die Hexe sieht kein Opfer, die Stimmen werden angesagt', async () => {
        render(<Holder roles={{ Wolf: 'WERWOLF', Gina: 'GUENSTLING', Leo: 'LEIBWAECHTER', Hexe: 'HEXE', Rita: 'RABE', Vera: 'DORFBEWOHNER', Theo: 'DORFBEWOHNER' }} />);
        await sleep();
        expect(screen.getByText('Günstling, wach auf.')).toBeInTheDocument();
        expect(screen.getByText('Werwolf, heb eine Hand, aber lass die Augen zu.')).toBeInTheDocument();
        await tap('Weiter');
        expect(screen.getByText('Hand runter. Günstling, schlaf ein.')).toBeInTheDocument();
        await tap('Vera'); await tap('Vera beschützen');
        expect(screen.getByText('Leibwächter, schlaf ein.')).toBeInTheDocument();
        await tap('Vera'); await tap('Vera ist das Opfer');
        expect(screen.getByText(/Kein Opfer/)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Vera retten' })).not.toBeInTheDocument();
        await tap('Weiter');
        expect(screen.getByText('Hexe, schlaf ein.')).toBeInTheDocument();
        await tap('Theo'); await tap('Theo markieren');
        expect(screen.getByText('Niemand ist gestorben.')).toBeInTheDocument();
        expect(screen.getByText(/Nur für dich: Vera/)).toHaveTextContent('Leibwächter');
        await tap('Zur Abstimmung');
        expect(screen.getByText('Der Rabe gibt Theo zwei zusätzliche Stimmen.')).toBeInTheDocument();
        await tap('Niemand wird gehängt');
        await tap('Alle schlafen');
        expect(screen.queryByRole('button', { name: 'Vera' })).not.toBeInTheDocument();   // nicht zweimal nacheinander
        expect(screen.getByRole('button', { name: 'Theo' })).toBeInTheDocument();
    });

    test('Dorfdepp: bleibt am Leben, der Erzähler wird bei der nächsten Abstimmung erinnert', async () => {
        render(<Holder roles={{ Wolf: 'WERWOLF', Doro: 'DORFDEPP', Vera: 'DORFBEWOHNER', Theo: 'DORFBEWOHNER', Uwe: 'DORFBEWOHNER' }} from={DAY} />);
        await tap('Doro'); await tap('Doro hängen');
        expect(screen.getByText('Doro wird nicht gehängt. Rolle: Dorfdepp.')).toBeInTheDocument();
        await tap('Weiter'); await tap('Alle schlafen');
        await tap('Kein Opfer'); await tap('Zur Abstimmung');
        expect(screen.getByText(/Ohne Stimme: Doro/)).toBeInTheDocument();
    });

    test('Gerber: gehängt, und das Spiel ist vorbei', async () => {
        render(<Holder roles={{ Wolf: 'WERWOLF', Gerd: 'GERBER', Vera: 'DORFBEWOHNER', Theo: 'DORFBEWOHNER' }} from={DAY} />);
        await tap('Gerd'); await tap('Gerd hängen');
        expect(screen.getByText('Der Gerber gewinnt!')).toBeInTheDocument();
        await tap('Ergebnis zeigen');
        expect(screen.getByText('Sieger: GERBER')).toBeInTheDocument();
    });
});

describe('Texte passen zur Zahl der Werwölfe', () => {
    const TWO: Record<string, Role> = { Wolf: 'WERWOLF', Wim: 'WERWOLF', Gina: 'GUENSTLING', Vera: 'DORFBEWOHNER', Theo: 'DORFBEWOHNER', Uwe: 'DORFBEWOHNER', Ida: 'DORFBEWOHNER', Leo: 'DORFBEWOHNER' };

    test('zwei wachen gemeinsam auf, stirbt einer, wird nur noch einer angesprochen', async () => {
        render(<Holder roles={TWO} />);
        expect(screen.getByText(/wenn alle Werwölfe tot sind/)).toBeInTheDocument();
        await sleep();
        expect(screen.getByText('Werwölfe, hebt eine Hand, aber lasst die Augen zu.')).toBeInTheDocument();
        await tap('Weiter');
        expect(screen.getByText('Hände runter. Günstling, schlaf ein.')).toBeInTheDocument();
        expect(screen.getByText('Werwölfe, wacht auf.')).toBeInTheDocument();
        expect(screen.getByText('Einigt euch auf ein Opfer.')).toBeInTheDocument();
        await tap('Vera'); await tap('Vera ist das Opfer');
        expect(screen.getByText('Werwölfe, schlaft ein.')).toBeInTheDocument();
        await tap('Zur Abstimmung');
        await tap('Wim'); await tap('Wim hängen'); await tap('Weiter'); await tap('Alle schlafen');
        expect(screen.getByText('Werwolf, wach auf.')).toBeInTheDocument();
        expect(screen.getByText('Zeig auf ein Opfer.')).toBeInTheDocument();
        await tap('Kein Opfer');
        expect(screen.getByText('Werwolf, schlaf ein.')).toBeInTheDocument();
    });

    test('fressen zwei Wölfe einen der ihren, waren in dieser Nacht trotzdem zwei wach', async () => {
        render(<Holder roles={{ ...TWO, Gina: 'DORFBEWOHNER' }} />);
        await sleep();
        await tap('Wim'); await tap('Wim ist das Opfer');
        expect(screen.getByText('Werwölfe, schlaft ein.')).toBeInTheDocument();
    });

    test('ein einzelner Werwolf: Einführung und Sieg in der Einzahl', async () => {
        render(<Holder roles={{ Wolf: 'WERWOLF', Vera: 'DORFBEWOHNER', Theo: 'DORFBEWOHNER' }} />);
        expect(screen.getByText(/wenn der Werwolf tot ist/)).toBeInTheDocument();
        await tap('Rollen erklären');
        expect(screen.getByText('Wählt jede Nacht ein Opfer.')).toBeInTheDocument();
        await tap('Weiter'); await tap('Alle schlafen');
        await tap('Vera'); await tap('Vera ist das Opfer');
        expect(screen.getByText('Der Werwolf gewinnt!')).toBeInTheDocument();
    });
});

test('Hexe ist selbst das Opfer und darf sich nicht heilen: Der Erzähler sieht, warum der Knopf fehlt', () => {
    const roles: Record<string, Role> = { Wolf: 'WERWOLF', Hexe: 'HEXE', Vera: 'DORFBEWOHNER', Theo: 'DORFBEWOHNER' };
    const game: Game = { ...newGame(Object.fromEntries(Object.entries(roles).map(([k, role]) => [k, { role, alive: true, inLove: false, deathReason: null }]))), stepIndex: 1, wolfVictim: 'Hexe' };
    render(<WerwolfNarrator actors={Object.keys(roles).map((k) => ({ key: k, name: k }))} game={game} rules={{ witchSelfHeal: false }} onGame={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Hexe retten' })).not.toBeInTheDocument();
    expect(screen.getByText(/darf sich nicht selbst retten/)).toBeInTheDocument();
});

describe('Sonderregeln', () => {
    test('Seherin sieht die genaue Rolle: keine Daumen, der Erzähler zeigt ihr den Bildschirm', async () => {
        render(<Holder roles={ROLES} rules={{ seerExactRole: true }} />);
        await tap('Rollen erklären');
        expect(screen.queryByText(/Daumen/)).not.toBeInTheDocument();
        await tap('Weiter'); await tap('Alle schlafen');
        expect(screen.getByText('Ich zeige dir ihre Rolle.')).toBeInTheDocument();
        await tap('Jan');
        expect(screen.getByText('Jäger')).toBeInTheDocument();
        expect(screen.getByText('Zeig ihr stumm diesen Bildschirm.')).toBeInTheDocument();
        expect(screen.queryByText(/Daumen/)).not.toBeInTheDocument();
    });

    const NIGHT = { stepIndex: 2, wolfVictim: 'Vera' };   // Seherin und Wolf waren schon dran
    const has = (name: string) => screen.queryByRole('button', { name }) !== null;

    test('ohne die Regel darf die Hexe retten und vergiften', async () => {
        render(<Holder roles={ROLES} from={NIGHT} />);
        await tap('Vera retten');
        expect(has('Gift einsetzen')).toBe(true);
    });

    test('nur ein Trank pro Nacht, egal welcher zuerst kommt; „Zurück“ gibt ihn wieder frei', async () => {
        render(<Holder roles={ROLES} from={NIGHT} rules={{ witchOnePotion: true }} />);
        const spoken = () => screen.getByRole('region', { name: 'Vorlesen' }).textContent;
        const before = spoken();
        await tap('Vera retten');
        expect(has('Gift einsetzen')).toBe(false);
        expect(screen.getByText(/nur ein Trank pro Nacht/)).toBeInTheDocument();
        expect(spoken()).toBe(before);
        await tap('Zurück');
        await tap('Gift einsetzen'); await tap('Theo'); await tap('Theo vergiften');
        expect(has('Vera retten')).toBe(false);
        await tap('Weiter');
        expect(screen.getByText(/^Vera ist gestorben/)).toBeInTheDocument();
        expect(screen.getByText(/^Theo ist gestorben/)).toBeInTheDocument();
    });
});
