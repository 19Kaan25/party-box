import { expect, test, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AuthSheet from './AuthSheet';

const guest = { user: { id: 'u', uid: 'u', isAnonymous: true }, userData: { name: 'Jörg', username: null, handle: null } };

function renderSheet(props = {}, auth = {}) {
    const calls = {
        setUsername: vi.fn().mockResolvedValue(true), register: vi.fn().mockResolvedValue(true),
        login: vi.fn().mockResolvedValue(true), requestPasswordReset: vi.fn().mockResolvedValue(true),
        setNewPassword: vi.fn().mockResolvedValue(true), setError: vi.fn(),
    };
    const authLogic = { ...guest, authActionLoading: false, error: null, ...calls, ...auth };
    const onClose = vi.fn();
    const onDone = vi.fn();
    const element = (extra = {}) => (
        <AuthSheet authLogic={{ ...authLogic, ...extra } as never}
            nickname="Jörg" view="register" onView={vi.fn()} onClose={onClose} onDone={onDone} {...props} />
    );
    const { rerender } = render(element());
    return { ...calls, onClose, onDone, update: (extra: object) => rerender(element(extra)) };
}

test('Registrieren: Name vorgeschlagen, dann Passwort, E-Mail bleibt freiwillig', async () => {
    const { setUsername, register, onDone, update } = renderSheet();
    expect(screen.getByLabelText('Benutzername')).toHaveValue('Joerg');
    await userEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    expect(setUsername).toHaveBeenCalledWith('Joerg');

    update({ userData: { name: 'Jörg', username: 'Joerg', handle: 'Joerg#4711' } });
    // Diese drei Angaben braucht der Schlüsselbund, um Name#1234 samt Passwort zu speichern.
    expect(screen.getByLabelText('Dein Name')).toHaveValue('Joerg#4711');
    expect(screen.getByLabelText('Dein Name')).toHaveAttribute('autocomplete', 'username');
    expect(screen.getByLabelText('Passwort')).toHaveAttribute('autocomplete', 'new-password');

    await userEvent.type(screen.getByLabelText('Passwort'), 'geheim{Enter}');
    expect(register).toHaveBeenCalledWith('geheim', '');
    expect(onDone).toHaveBeenCalled();
});

test('derselbe Name wird nicht noch einmal gesetzt, sonst wechselt der Code', async () => {
    const { setUsername } = renderSheet({}, { userData: { name: 'Jörg', username: 'Joerg', handle: 'Joerg#4711' } });
    await userEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    expect(setUsername).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Dein Name')).toHaveValue('Joerg#4711');
});

test('Passwörter unter 6 Zeichen gehen nicht', async () => {
    renderSheet({}, { userData: { name: 'Jörg', username: 'Joerg', handle: 'Joerg#4711' } });
    await userEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    await userEvent.type(screen.getByLabelText('Passwort'), '12345');
    expect(screen.getByRole('button', { name: 'Account erstellen' })).toBeDisabled();
});

test('eine ungültige E-Mail beim Registrieren schluckt nicht der Browser', async () => {
    const { register } = renderSheet({}, { userData: { name: 'Jörg', username: 'Joerg', handle: 'Joerg#4711' } });
    await userEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    await userEvent.type(screen.getByLabelText('E-Mail (freiwillig)'), 'quatsch');
    await userEvent.type(screen.getByLabelText('Passwort'), 'geheim{Enter}');
    expect(register).toHaveBeenCalledWith('geheim', 'quatsch');
});

test('Anmelden mit Name#1234 und Enter', async () => {
    const { login, onDone } = renderSheet({ view: 'login' });
    expect(screen.getByLabelText('Name#1234 oder E-Mail')).toHaveAttribute('autocomplete', 'username');
    await userEvent.type(screen.getByLabelText('Name#1234 oder E-Mail'), 'Kaan#1234');
    await userEvent.type(screen.getByLabelText('Passwort'), 'geheim{Enter}');
    expect(login).toHaveBeenCalledWith('Kaan#1234', 'geheim');
    expect(onDone).toHaveBeenCalled();
});

test('eine gescheiterte Anmeldung lässt das Fenster offen', async () => {
    const { onDone } = renderSheet({ view: 'login' }, { login: vi.fn().mockResolvedValue(false), error: 'Passwort falsch.' });
    await userEvent.type(screen.getByLabelText('Name#1234 oder E-Mail'), 'Kaan#1234');
    await userEvent.type(screen.getByLabelText('Passwort'), 'geheim{Enter}');
    expect(onDone).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Passwort falsch.');
});

test('schließt bei Tipp daneben und mit Escape', async () => {
    const { onClose } = renderSheet();
    await userEvent.click(screen.getByLabelText('Benutzername'));
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByTestId('sheet-backdrop'));
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
});

test('ein neues Passwort nach dem Reset lässt sich nicht aus Versehen wegtippen', async () => {
    const { onClose, setNewPassword } = renderSheet({ view: 'recovery' });
    await userEvent.click(screen.getByTestId('sheet-backdrop'));
    await userEvent.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText('Neues Passwort'), 'geheim{Enter}');
    expect(setNewPassword).toHaveBeenCalledWith('geheim');
});

test.each(['login', 'register'])('%s: „Mit Google anmelden“ nur, wenn Google eingerichtet ist', async (view) => {
    renderSheet({ view });
    expect(screen.queryByRole('button', { name: 'Mit Google anmelden' })).not.toBeInTheDocument();
    cleanup();
    const loginWithGoogle = vi.fn();
    renderSheet({ view }, { loginWithGoogle });
    await userEvent.click(screen.getByRole('button', { name: 'Mit Google anmelden' }));
    expect(loginWithGoogle).toHaveBeenCalledOnce();
});

test('nach Google fehlt nur der Benutzername: Vorschlag steht drin, ohne Passwort', async () => {
    const { setUsername, onDone, onClose } = renderSheet({ view: 'name', nickname: 'Spieler' }, { googleName: 'Jörg' });
    expect(screen.getByLabelText('Benutzername')).toHaveValue('Joerg');
    await userEvent.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    expect(setUsername).toHaveBeenCalledWith('Joerg');
    expect(onDone).toHaveBeenCalled();
    expect(screen.queryByLabelText('Passwort')).not.toBeInTheDocument();
});
