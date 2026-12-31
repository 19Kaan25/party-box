import { expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RequestCards from './RequestCards';

const person = { username: 'Anna', discriminator: '1111', display_name: 'Anna', avatar_path: '', created_at: '' };
const invite = { ...person, id: 'i1', from_user: 'a', lobby_code: 'K7RM' };

function renderCards(props = {}) {
    const handlers = {
        onAcceptInvite: vi.fn().mockResolvedValue(null), onDeclineInvite: vi.fn(),
        onRespondFriend: vi.fn(), onRespondJoin: vi.fn(),
    };
    render(<RequestCards invites={[]} incoming={[]} joinRequests={[]} inLobby={false} inGame={false} {...handlers} {...props} />);
    return handlers;
}

test('scheitert der Beitritt, steht der Grund auf der Karte', async () => {
    renderCards({ invites: [invite], onAcceptInvite: vi.fn().mockResolvedValue({ message: 'Spiel läuft bereits.', needsName: false }) });
    await userEvent.click(screen.getByRole('button', { name: 'Beitreten' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Spiel läuft bereits.');
    expect(screen.queryByLabelText('Nickname')).not.toBeInTheDocument();
});

test('ist der Name vergeben, tritt man mit einem neuen direkt von der Karte bei', async () => {
    const onAcceptInvite = vi.fn()
        .mockResolvedValueOnce({ message: 'Dieser Name ist bereits in der Lobby vergeben.', needsName: true })
        .mockResolvedValue(null);
    renderCards({ invites: [invite], onAcceptInvite });
    await userEvent.click(screen.getByRole('button', { name: 'Beitreten' }));
    await userEvent.type(await screen.findByLabelText('Nickname'), 'Ben2{Enter}');
    expect(onAcceptInvite).toHaveBeenLastCalledWith(invite, 'Ben2');
});

test('warnt, dass man die aktuelle Lobby verlässt', () => {
    renderCards({ invites: [invite], inLobby: true });
    expect(screen.getByText(/verlässt dafür deine Lobby/)).toBeInTheDocument();
});

test('eine Freundschaftsanfrage lässt sich direkt annehmen', async () => {
    const { onRespondFriend } = renderCards({ incoming: [{ ...person, id: 'a' }] });
    await userEvent.click(screen.getByRole('button', { name: 'Annehmen' }));
    expect(onRespondFriend).toHaveBeenCalledWith('a', true);
});

test('eine weggetippte Freundschaftsanfrage wird nicht abgelehnt', async () => {
    const { onRespondFriend } = renderCards({ incoming: [{ ...person, id: 'a' }] });
    await userEvent.click(screen.getByRole('button', { name: 'Später' }));
    expect(screen.queryByRole('button', { name: 'Annehmen' })).not.toBeInTheDocument();
    expect(onRespondFriend).not.toHaveBeenCalled();
});

test('im laufenden Spiel stören nur Einladungen, keine Anfragen', () => {
    renderCards({ inGame: true, invites: [invite], incoming: [{ ...person, id: 'a' }], joinRequests: [{ ...person, id: 'j', from_user: 'a' }] });
    expect(screen.getByRole('button', { name: 'Beitreten' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Annehmen' })).not.toBeInTheDocument();
});

test('Freundschaftsanfragen kommen nacheinander, und die Seite darunter lässt Platz', async () => {
    renderCards({ incoming: [{ ...person, id: 'a' }, { ...person, id: 'b', username: 'Ben' }] });
    expect(screen.getAllByRole('button', { name: 'Annehmen' })).toHaveLength(1);
    expect(document.querySelector('[data-bottom-banner]')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Später' }));
    expect(screen.getByText('Ben#1111')).toBeInTheDocument();
});
