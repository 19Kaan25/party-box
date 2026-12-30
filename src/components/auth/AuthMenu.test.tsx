import { expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AuthMenu from './AuthMenu';

const auth = { user: { isAnonymous: true }, userData: null, setError: vi.fn(), setNewPassword: vi.fn() };
const renderMenu = (props = {}) => render(<AuthMenu authLogic={{ ...auth, ...props }} onOpenProfile={vi.fn()} />);

test.each(['Anmelden', 'Registrieren'])('„%s“ schließt bei Tipp auf den restlichen Bildschirm', async (name) => {
    renderMenu();
    await userEvent.click(screen.getByRole('button', { name }));
    await userEvent.click(screen.getByPlaceholderText('E-Mail'));
    expect(screen.getByPlaceholderText('E-Mail')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('auth-backdrop'));
    expect(screen.queryByPlaceholderText('E-Mail')).not.toBeInTheDocument();
});

test('schließt mit Escape', async () => {
    renderMenu();
    await userEvent.click(screen.getByRole('button', { name: 'Anmelden' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByPlaceholderText('E-Mail')).not.toBeInTheDocument();
});

test('ein neues Passwort nach dem Reset lässt sich nicht aus Versehen wegtippen', () => {
    renderMenu({ recoveryMode: true });
    expect(screen.getByPlaceholderText(/Neues Passwort/)).toBeInTheDocument();
    expect(screen.queryByTestId('auth-backdrop')).not.toBeInTheDocument();
});
