// Der Erzähler tippt sich mit einem kleinen Halter durch Nacht und Tag. Kein Netzwerk.
import { useState } from 'react';
import { expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import WerwolfNarrator from './WerwolfNarrator';
import { newGame, type Role } from './werwolfLogic';

const RULES = { witchSelfHeal: true, amorFirstNightOnly: true };
const ROLES: Record<string, Role> = { Wolf: 'WERWOLF', Susi: 'SEHERIN', Hexe: 'HEXE', Jan: 'JAEGER', Vera: 'DORFBEWOHNER', Theo: 'DORFBEWOHNER' };

function Holder({ roles }: { roles: Record<string, Role> }) {
    const [game, setGame] = useState(() => newGame(Object.fromEntries(
        Object.entries(roles).map(([k, role]) => [k, { role, alive: true, inLove: false, deathReason: null }]),
    )));
    if (game.over) return <p>Sieger: {game.winner}</p>;
    return <WerwolfNarrator actors={Object.keys(roles).map((k) => ({ key: k, name: k }))} game={game} rules={RULES} onGame={setGame} />;
}
const tap = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));

test('eine ganze Nacht: jeder Schritt sagt, was man vorliest und tippt', async () => {
    render(<Holder roles={ROLES} />);
    expect(screen.getByText(/Es wird Nacht/)).toBeInTheDocument();
    await tap('Alle schlafen');
    expect(screen.getByText(/Seherin, wach auf/)).toBeInTheDocument();
    await tap('Wolf');
    expect(screen.getByText('Werwolf')).toBeInTheDocument();          // sofort das Ergebnis, ohne Bestätigen
    expect(screen.getByText(/Daumen runter/)).toBeInTheDocument();
    await tap('Weiter');

    expect(screen.getByText(/Werwölfe, wacht auf/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Erst antippen' })).toBeDisabled();
    await tap('Vera');
    await tap('Vera ist das Opfer');

    expect(screen.getByText('Werwölfe, schlaft ein.')).toBeInTheDocument();
    expect(screen.getByText(/Hexe, wach auf/)).toBeInTheDocument();
    await tap('Vera retten');
    await tap('Weiter');
    expect(screen.getByText(/Niemand ist gestorben/)).toBeInTheDocument();
});

test('Zurück nimmt den letzten Tipp zurück', async () => {
    render(<Holder roles={ROLES} />);
    expect(screen.queryByRole('button', { name: 'Zurück' })).not.toBeInTheDocument();
    await tap('Alle schlafen');
    await tap('Wolf');
    await tap('Zurück');
    expect(screen.getByRole('button', { name: 'Vera' })).toBeInTheDocument();
    expect(screen.queryByText(/Daumen runter/)).not.toBeInTheDocument();
});

test('Hexe vergiftet: Gift öffnet die Auswahl, wer schon Opfer ist, steht nicht zur Wahl', async () => {
    render(<Holder roles={ROLES} />);
    await tap('Alle schlafen');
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
    await tap('Alle schlafen');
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
    await tap('Alle schlafen');
    await tap('Jan'); await tap('Jan ist das Opfer');
    expect(screen.getByText('Werwölfe, schlaft ein.')).toBeInTheDocument();   // auch ohne Hexe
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
    await tap('Alle schlafen');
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
