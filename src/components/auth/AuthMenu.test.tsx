import { expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AuthMenu from './AuthMenu';

test.each([['Anmelden', 'login'], ['Registrieren', 'register']])('Gäste öffnen „%s“', async (name, view) => {
    const onOpenAuth = vi.fn();
    render(<AuthMenu authLogic={{ user: { isAnonymous: true }, userData: null }} onOpenProfile={vi.fn()} onOpenAuth={onOpenAuth} />);
    await userEvent.click(screen.getByRole('button', { name }));
    expect(onOpenAuth).toHaveBeenCalledWith(view);
});

test('mit Account führt der Knopf dorthin, wo etwas Neues liegt', async () => {
    const onOpenProfile = vi.fn();
    render(<AuthMenu authLogic={{ user: { isAnonymous: false }, userData: { handle: 'Anna#1111' } }}
        onOpenProfile={onOpenProfile} onOpenAuth={vi.fn()} badgeCount={1} inviteCount={1} />);
    await userEvent.click(screen.getByRole('button', { name: /Anna#1111/ }));
    expect(onOpenProfile).toHaveBeenCalledWith('einladungen');
});
