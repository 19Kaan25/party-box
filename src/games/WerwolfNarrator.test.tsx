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
    if (game.winner) return <p>Sieger: {game.winner}</p>;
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
    expect(screen.getByText(/Gestorben sind: Vera und Theo/)).toBeInTheDocument();
});

test('Abstimmung trifft den Jäger: erst sein Schuss, dann die Nacht mit Ansage der Toten', async () => {
    render(<Holder roles={{ ...ROLES, Uwe: 'DORFBEWOHNER', Ida: 'DORFBEWOHNER' }} />);
    await tap('Alle schlafen');
    await tap('Theo'); await tap('Weiter');
    await tap('Kein Opfer'); await tap('Weiter');
    await tap('Zur Abstimmung');
    await tap('Jan'); await tap('Jan hängen');
    expect(screen.getByText(/Jan war der Jäger/)).toBeInTheDocument();
    await tap('Theo'); await tap('Theo erschießen');
    expect(screen.getByText(/Gestorben sind: Jan und Theo/)).toBeInTheDocument();
    expect(screen.getByText('Nacht 2')).toBeInTheDocument();
    // Zurück und noch einmal abstimmen: Die Ansage kommt wieder.
    await tap('Alle schlafen');
    await tap('Zurück'); await tap('Uwe'); await tap('Uwe erschießen');
    expect(screen.getByText(/Gestorben sind: Jan und Uwe/)).toBeInTheDocument();
});

test('„Rollen“ zeigt alle und korrigiert, ein Sieg beendet das Spiel', async () => {
    render(<Holder roles={ROLES} />);
    await tap('Rollen');
    expect(screen.getByRole('dialog', { name: 'Alle Rollen' })).toHaveTextContent(/Wolf.*Werwolf/);
    await tap('Wolf: tot');
    expect(screen.getByText('Sieger: DORF')).toBeInTheDocument();
});
