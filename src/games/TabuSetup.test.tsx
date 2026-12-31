import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import TabuSetup from './TabuSetup';
import { CATEGORY_NAMES } from './tabuUi';

const players = ['Kaan', 'Anna', 'Ben', 'Lena'].map((name, i) => ({ id: `p${i}`, name }));
const teams = { red: ['p0', 'p1'], blue: ['p2', 'p3'] };

function show(props = {}) {
    const updateSetup = vi.fn();
    const onStart = vi.fn();
    render(<TabuSetup players={players} setup={{ teams }} isHost updateSetup={updateSetup} onStart={onStart} {...props} />);
    return { updateSetup, onStart };
}
const start = () => screen.getByRole('button', { name: 'Spiel starten' });
const group = (name: string | RegExp) => within(screen.getByRole('group', { name }));

describe('TabuSetup', () => {
    it('startet mit den gewählten Einstellungen', async () => {
        const { onStart } = show();
        await userEvent.click(start());
        expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ mode: 'TEAMS', seconds: 60, teams }));
    });

    it('sagt direkt am Startknopf, was noch fehlt', () => {
        show({ setup: { teams, categories: [] } });
        expect(start()).toBeDisabled();
        expect(start()).toHaveAccessibleDescription('Wähle mindestens eine Kategorie.');
    });

    it('zeigt an, was ausgewählt ist, und ändert eine Einfachauswahl', async () => {
        const { updateSetup } = show();
        expect(group('Rundenzeit').getByRole('button', { name: '60 s' })).toHaveAttribute('aria-pressed', 'true');
        await userEvent.click(group('Rundenzeit').getByRole('button', { name: '90 s' }));
        expect(updateSetup).toHaveBeenCalledWith('seconds', 90);
    });

    it('wählt bei Mehrfachauswahl einzeln ab und wieder an', async () => {
        const { updateSetup } = show({ setup: { teams, difficulties: [3, 4] } });
        await userEvent.click(group('Schwierigkeit').getByRole('button', { name: 'Mittel' }));
        expect(updateSetup).toHaveBeenLastCalledWith('difficulties', [3]);
        await userEvent.click(group('Schwierigkeit').getByRole('button', { name: 'Schwer' }));
        expect(updateSetup).toHaveBeenLastCalledWith('difficulties', [3, 4, 5]);
    });

    it('hält seltene Regeln eingeklappt', async () => {
        show();
        const more = screen.getByText('Weitere Regeln').closest('details');
        expect(more).not.toHaveAttribute('open');
        await userEvent.click(screen.getByText('Weitere Regeln'));
        expect(more).toHaveAttribute('open');
        expect(group('Strafe für Tabu').getByRole('button', { name: '−1' })).toHaveAttribute('aria-pressed', 'true');
    });

    it('lässt Mitspieler nur zusehen', () => {
        show({ isHost: false });
        expect(screen.queryByRole('button', { name: 'Spiel starten' })).not.toBeInTheDocument();
        expect(screen.getByText('Der Host wählt aus und startet.')).toBeInTheDocument();
        expect(group('Rundenzeit').getByRole('button', { name: '90 s' })).toBeDisabled();
    });

    it('zu zweit geht es nicht los', () => {
        show({ players: players.slice(0, 2) });
        expect(start()).toBeDisabled();
        expect(start()).toHaveAccessibleDescription(/mindestens 3 Spieler/);
    });

    it('zu dritt spielt jeder gegen jeden, auch wenn vorher Teams gewählt waren', async () => {
        const { onStart } = show({ players: players.slice(0, 3), setup: { mode: 'TEAMS', teams, steal: true } });
        expect(screen.queryByRole('button', { name: 'Teams' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Neu mischen/ })).not.toBeInTheDocument();
        await userEvent.click(start());
        expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ mode: 'SOLO', steal: false }));
    });

    it.each([
        ['jemand ohne Team', { red: ['p0', 'p1'], blue: ['p2'] }, /Lena/],
        ['ein Team mit nur einer Person', { red: ['p0', 'p1', 'p2'], blue: ['p3'] }, /mindestens 2 Personen/],
    ])('sperrt den Start: %s', (_, wrong, reason) => {
        show({ setup: { teams: wrong } });
        expect(start()).toBeDisabled();
        expect(start()).toHaveAccessibleDescription(reason);
    });

    it('Regeln nur für Teams gibt es bei jeder gegen jeden nicht', () => {
        show({ setup: { mode: 'SOLO' } });
        expect(screen.queryByRole('button', { name: 'Klauen', hidden: true })).not.toBeInTheDocument();
        expect(start()).toBeEnabled();
    });

    it('Überspringen: Anzahl beginnt bei 3 und lässt sich verstellen', async () => {
        const { updateSetup } = show({ setup: { teams, skips: 3 } });
        await userEvent.click(screen.getByText('Weitere Regeln'));
        await userEvent.click(screen.getByRole('button', { name: 'Überspringen erhöhen' }));
        expect(updateSetup).toHaveBeenLastCalledWith('skips', 4);
        await userEvent.click(screen.getByRole('button', { name: 'Unbegrenzt' }));
        expect(updateSetup).toHaveBeenLastCalledWith('skips', -1);
    });

    it('holt aufgeklappte Regeln ins Bild, sonst liegen sie hinter dem Startknopf', async () => {
        const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
        show();
        await userEvent.click(screen.getByText('Weitere Regeln'));
        await vi.waitFor(() => expect(scroll).toHaveBeenCalledTimes(1));
        expect(scroll.mock.contexts[0]).toBe(screen.getByText('Weitere Regeln').closest('details'));
        await userEvent.click(screen.getByText('Weitere Regeln'));
        await new Promise((done) => setTimeout(done, 20));
        expect(scroll).toHaveBeenCalledTimes(1);
    });

    it('Kategorien bleiben gleich groß: das Kästchen ist an und aus da', () => {
        show({ setup: { teams, difficulties: [3] } });
        for (const name of ['Leicht', 'Mittel']) {
            expect(group('Schwierigkeit').getByRole('button', { name }).querySelectorAll('svg')).toHaveLength(1);
        }
    });

    it('wählt alle Kategorien auf einmal ab und wieder an', async () => {
        const all = show();
        expect(group(/^Kategorien/).getByRole('button', { name: 'Alle' })).toBeDisabled();
        await userEvent.click(group(/^Kategorien/).getByRole('button', { name: 'Keine' }));
        expect(all.updateSetup).toHaveBeenLastCalledWith('categories', []);
        cleanup();
        const none = show({ setup: { teams, categories: [] } });
        expect(group(/^Kategorien/).getByRole('button', { name: 'Keine' })).toBeDisabled();
        await userEvent.click(group(/^Kategorien/).getByRole('button', { name: 'Alle' }));
        expect(none.updateSetup).toHaveBeenLastCalledWith('categories', Object.keys(CATEGORY_NAMES));
    });

    it('zeigt jede Kategorie genau einmal', () => {
        show();
        const shown = group(/^Kategorien/).getAllByRole('button').filter((b) => b.hasAttribute('aria-pressed')).map((b) => b.textContent);
        expect(shown.sort()).toEqual(Object.values(CATEGORY_NAMES).sort());
    });
});
