import { expect, test } from 'vitest';
import { parseHandle } from './useFriends';

test.each([
    ['Kaan#1234', { username: 'Kaan', discriminator: '1234' }],
    ['  @kaan_25#0007 ', { username: 'kaan_25', discriminator: '0007' }],
])('parseHandle(%j) zerlegt Name und Code', (input, expected) => {
    expect(parseHandle(input)).toEqual(expected);
});

test.each(['Kaan', 'Kaan#123', 'Kaan#12345', 'ka#1234', 'Kä#1234', '', null])(
    'parseHandle(%j) ohne gültigen Code ist null',
    (input) => expect(parseHandle(input)).toBeNull(),
);
