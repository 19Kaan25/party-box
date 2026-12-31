import { expect, test } from 'vitest';
import { parseHandle, suggestUsername } from './handle';

test.each([
    ['Kaan#1234', { username: 'Kaan', discriminator: '1234' }],
    ['  @kaan_25#0007 ', { username: 'kaan_25', discriminator: '0007' }],
    ['Hey, füg mich bei PartyBox hinzu: Kaan#1234 😊', { username: 'Kaan', discriminator: '1234' }],
    ['PartyBox Kaan#1234', { username: 'Kaan', discriminator: '1234' }],
    ['(Kaan#1234).', { username: 'Kaan', discriminator: '1234' }],
])('parseHandle(%j) findet Name und Code', (input, expected) => {
    expect(parseHandle(input)).toEqual(expected);
});

test.each(['Kaan', 'Kaan#123', 'Kaan#12345', 'ka#1234', 'Kä#1234', 'Müller#1234', 'test@example.org', '', null])(
    'parseHandle(%j) ohne gültigen Namen ist null',
    (input) => expect(parseHandle(input)).toBeNull(),
);

test.each([
    ['Kaan', 'Kaan'], ['Jörg Müller', 'JoergMueller'], ['Zoë!', 'Zoe'], ['Al', ''], ['', ''], ['Spieler', ''],
    ['Bartholomäus der Große', 'BartholomaeusderGros'],
])('suggestUsername(%j) schlägt %j vor', (nickname, expected) => {
    expect(suggestUsername(nickname)).toBe(expected);
});
