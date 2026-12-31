import { expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import InstallSteps from './InstallSteps';
import PushCard from './PushCard';

test('iPhone: Teilen steckt im Seitenmenü, danach „Mehr anzeigen“ und „Als Web-App öffnen“', () => {
    render(<InstallSteps ios />);
    const steps = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(steps).toHaveLength(3);
    expect(steps[0]).toMatch(/neben der Adresse.*Teilen/);
    expect(steps[1]).toMatch(/Mehr anzeigen.*Home-Bildschirm/);
    expect(steps[2]).toMatch(/Als Web-App öffnen.*Hinzufügen/);
});

test('Android: die Bezeichnungen aus Chrome', () => {
    render(<InstallSteps ios={false} />);
    expect(screen.getAllByRole('listitem').map((li) => li.textContent).join(' ')).toMatch(/Installieren und Verknüpfung erstellen.*Installieren/);
});

test('die Frage nach Mitteilungen zeigt am iPhone dieselben Schritte', () => {
    render(<PushCard push={{ status: 'install', enable: vi.fn(), busy: false, saveFailed: false } as never} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
});
