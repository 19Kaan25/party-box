import { afterEach, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ProfileModal from './ProfileModal';

function renderProfile(email: string, auth = {}) {
    const setEmail = vi.fn().mockResolvedValue(true);
    const authLogic = {
        user: { id: 'u', email }, userData: { name: 'Kaan', username: 'Kaan', handle: 'Kaan#1234' },
        setEmail, setError: vi.fn(), error: null, authActionLoading: false, ...auth,
    };
    render(<ProfileModal authLogic={authLogic as never} friendsLogic={{ incoming: [], invites: [], joinRequests: [] } as never}
        inLobby={false} memberIds={[]} push={{ status: 'unsupported' } as never} onClose={vi.fn()} onAcceptInvite={vi.fn()} />);
    return { setEmail };
}
afterEach(() => vi.restoreAllMocks());

test('die E-Mail lässt sich nach Rückfrage entfernen', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const { setEmail } = renderProfile('kaan@example.org');
    await userEvent.click(screen.getByRole('button', { name: 'E-Mail entfernen' }));
    expect(setEmail).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'E-Mail entfernen' }));
    expect(confirm.mock.calls[0][0]).toMatch(/Passwort/);
    expect(setEmail).toHaveBeenCalledWith('');
});

test('ohne eigene E-Mail gibt es nichts zu entfernen', () => {
    renderProfile('u@konto.partybox.local');
    expect(screen.queryByRole('button', { name: 'E-Mail entfernen' })).not.toBeInTheDocument();
});

test('eine ungültige E-Mail schluckt nicht der Browser, die Meldung steht beim Feld', async () => {
    const setEmail = vi.fn().mockResolvedValue(false);
    renderProfile('u@konto.partybox.local', { setEmail, error: 'Bitte gib eine gültige E-Mail-Adresse ein.' });
    await userEvent.click(screen.getByRole('button', { name: 'E-Mail hinzufügen' }));
    await userEvent.type(screen.getByLabelText('E-Mail'), 'quatsch{Enter}');
    expect(setEmail).toHaveBeenCalledWith('quatsch');
    expect(screen.getByLabelText('E-Mail').closest('form')).toContainElement(screen.getByRole('alert'));
});
