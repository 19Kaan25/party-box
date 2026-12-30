import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FriendsPanel from './FriendsPanel';

const person = (id: string, username: string, more = {}) => ({
    id, username, discriminator: '1111', display_name: username, avatar_path: '', online: false, in_lobby: false,
    last_seen_at: new Date().toISOString(), direction: 'accepted', status: 'accepted', ...more,
});

function renderPanel(friendsLogic = {}, props = {}) {
    const calls = { inviteToLobby: vi.fn(), requestToJoin: vi.fn(), sendRequest: vi.fn().mockResolvedValue(true), setError: vi.fn(), respond: vi.fn(), removeFriend: vi.fn() };
    render(<FriendsPanel ownHandle="Kaan#1234" inLobby memberIds={['me']} push={{ status: 'on' } as never}
        friendsLogic={{ friends: [], incoming: [], outgoing: [], recent: [], invited: {}, joinAsked: {}, inviteErrors: {}, error: '', busy: false, ...calls, ...friendsLogic } as never}
        {...props} />);
    return calls;
}
const row = (name: RegExp) => within(screen.getByText(name).closest('li')!);

beforeEach(() => localStorage.clear());

test('wer online ist, steht oben, ein Tipp lädt ein', async () => {
    const { inviteToLobby } = renderPanel({ friends: [person('a', 'Anna'), person('b', 'Ben', { online: true })] });
    expect(screen.getAllByText(/^(Anna|Ben)#/).map((e) => e.textContent)).toEqual(['Ben#1111', 'Anna#1111']);
    await userEvent.click(row(/^Ben#/).getByRole('button', { name: 'Einladen' }));
    expect(inviteToLobby).toHaveBeenCalledWith('b');
});

test.each([
    ['sent', 'Mitteilung geschickt'], ['no_device', 'hat Mitteilungen nicht an'], ['failed', 'Mitteilung kam nicht an'],
])('nach dem Einladen steht dort, was mit der Mitteilung ist: %s', (push, text) => {
    renderPanel({ friends: [person('a', 'Anna')], invited: { a: { at: Date.now(), push } } });
    expect(row(/^Anna#/).getByRole('button', { name: 'Eingeladen' })).toBeDisabled();
    expect(screen.getByText(new RegExp(text))).toBeInTheDocument();
});

test('nach 10 Sekunden geht dieselbe Einladung noch einmal, das Ergebnis bleibt lesbar', async () => {
    const { inviteToLobby } = renderPanel({ friends: [person('a', 'Anna')], invited: { a: { at: Date.now() - 10_000, push: 'sent' } } });
    await userEvent.click(row(/^Anna#/).getByRole('button', { name: 'Einladen' }));
    expect(inviteToLobby).toHaveBeenCalledWith('a');
    expect(screen.getByText('Mitteilung geschickt')).toBeInTheDocument();
});

test('wer schon in der Lobby sitzt, wird nicht eingeladen', () => {
    renderPanel({ friends: [person('a', 'Anna', { online: true, in_lobby: true })] }, { memberIds: ['me', 'a'] });
    expect(screen.getByText('in deiner Lobby')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Einladen' })).not.toBeInTheDocument();
});

test('ein Freund in einer anderen Lobby lässt sich fragen', async () => {
    const { requestToJoin } = renderPanel({ friends: [person('a', 'Anna', { online: true, in_lobby: true })] }, { inLobby: false });
    await userEvent.click(screen.getByRole('button', { name: 'Beitreten' }));
    expect(requestToJoin).toHaveBeenCalledWith('a');
});

test('Hinzufügen nimmt eine ganze Nachricht und sagt danach Bescheid', async () => {
    const { sendRequest } = renderPanel();
    await userEvent.type(screen.getByLabelText('Freund hinzufügen'), 'Füg mich hinzu: Ben#2222{Enter}');
    expect(sendRequest).toHaveBeenCalledWith('Füg mich hinzu: Ben#2222');
    expect(await screen.findByRole('status')).toHaveTextContent('Anfrage an Ben#2222 geschickt');
});

test('zuletzt zusammen gespielt: ein Tipp schickt die Anfrage', async () => {
    const { sendRequest } = renderPanel({ recent: [person('c', 'Clara')] });
    await userEvent.click(row(/^Clara#/).getByRole('button', { name: 'Hinzufügen' }));
    expect(sendRequest).toHaveBeenCalledWith('Clara#1111');
});

test('fragt einmal nach Mitteilungen und merkt sich „Nicht jetzt“', async () => {
    const push = { status: 'ask', enable: vi.fn() };
    renderPanel({}, { push });
    await userEvent.click(screen.getByRole('button', { name: 'Nicht jetzt' }));
    expect(screen.queryByText('Mitteilungen einschalten?')).not.toBeInTheDocument();
    expect(localStorage.getItem('push-card-dismissed')).toBe('1');
});

test('der eigene QR-Code zeigt den eigenen Namen', async () => {
    renderPanel();
    await userEvent.click(screen.getByRole('button', { name: 'Mein QR-Code' }));
    expect(await screen.findByRole('img', { name: 'QR-Code für Kaan#1234' })).toBeInTheDocument();
});
