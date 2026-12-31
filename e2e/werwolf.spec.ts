import { expect, test, type Browser, type Page } from '@playwright/test';

/** Eigener Browser-Kontext = eigene anonyme Sitzung, wie ein eigenes Handy. */
async function openPlayer(browser: Browser, nickname: string): Promise<Page> {
    const page = await (await browser.newContext()).newPage();
    await page.addInitScript(() => localStorage.setItem('install-banner-dismissed', '1'));
    await page.goto('/');
    const nameField = page.getByPlaceholder('z.B. PlayerOne');
    await expect(nameField).toHaveValue(/.+/);
    await nameField.fill(nickname);
    return page;
}

const names = ['Berta', 'Cem', 'Dana', 'Emil'];

/** Lobby mit Hosti als Erzähler und vier Mitspielern, in den Werwolf-Einstellungen. */
async function openWerwolf(browser: Browser) {
    const host = await openPlayer(browser, 'Hosti');
    await host.getByRole('button', { name: 'Neue Lobby erstellen' }).click();
    const codeHeading = host.getByRole('heading', { level: 2, name: /^[A-Z0-9]{4}$/ });
    await expect(codeHeading).toBeVisible();
    const code = (await codeHeading.textContent())!.trim();

    const guests = await Promise.all(names.map((name) => openPlayer(browser, name)));
    for (const guest of guests) {
        await guest.getByPlaceholder('z. B. K7RM').fill(code);
        await guest.getByRole('button', { name: 'Beitreten' }).click();
    }
    await expect(host.getByRole('heading', { name: 'Spieler (5)' })).toBeVisible();

    await host.getByRole('heading', { name: 'Werwolf', level: 4 }).click();
    return { host, guests };
}

/** Jedes Handy zeigt seine Rolle nur, solange man die Karte gedrückt hält. */
const readRoles = (guests: Page[]) => Promise.all(guests.map(async (guest) => {
    const card = guest.getByRole('button', { name: /^Deine Rolle/ });
    await card.focus();
    await guest.keyboard.down('Space');
    const role = (await guest.locator('button h3').textContent())!.trim();
    await guest.keyboard.up('Space');
    await expect(guest.locator('button h3')).toBeHidden();
    return role;
}));

test('Werwolf, jeder sein Handy: Der Erzähler wird durch Nacht und Tag geführt, das Dorf gewinnt', async ({ browser }) => {
    const { host, guests } = await openWerwolf(browser);

    // Der Vorschlag für vier Mitspieler passt schon: Werwolf, Seherin, zwei Dorfbewohner.
    await host.getByRole('button', { name: 'Spiel starten' }).click();

    const roles = await readRoles(guests);
    const wolf = names[roles.indexOf('Werwolf')];
    const villager = names[roles.indexOf('Dorfbewohner')];

    await host.getByRole('button', { name: 'Rollen erklären' }).click();
    await expect(host.getByText('Diese Rollen sind im Spiel:')).toBeVisible();
    await host.getByRole('button', { name: 'Weiter' }).click();

    // Nacht: Seherin, Werwölfe. Erst am Morgen erfährt das Opfer, dass es tot ist.
    await host.getByRole('button', { name: 'Alle schlafen' }).click();
    await expect(host.getByText('Seherin, wach auf.')).toBeVisible();
    await host.getByRole('button', { name: wolf, exact: true }).click();
    await expect(host.getByText('👍 Daumen hoch: Werwolf')).toBeVisible();
    await host.getByRole('button', { name: 'Weiter' }).click();
    await host.getByRole('button', { name: villager, exact: true }).click();
    await host.getByRole('button', { name: `${villager} ist das Opfer` }).click();
    await expect(host.getByText(`${villager} ist gestorben. Rolle: Dorfbewohner.`)).toBeVisible();
    const victim = guests[names.indexOf(villager)];
    await expect(victim.getByText('Es ist Tag')).toBeVisible();
    await expect(victim.getByText('Du bist tot.')).toBeHidden();

    // Tag: Das Dorf hängt den Werwolf und gewinnt, auf allen Handys.
    await host.getByRole('button', { name: 'Zur Abstimmung' }).click();
    await expect(victim.getByText('Du bist tot.')).toBeVisible();
    await host.getByRole('button', { name: wolf, exact: true }).click();
    await host.getByRole('button', { name: `${wolf} hängen` }).click();
    await expect(host.getByText(`${wolf} wird gehängt. Rolle: Werwolf.`)).toBeVisible();
    await host.getByRole('button', { name: 'Ergebnis zeigen' }).click();
    for (const page of [host, ...guests]) await expect(page.getByText('Das Dorf gewinnt!')).toBeVisible();
});

test('Werwolf: Der Jäger stirbt nachts und schießt an seinem Handy, danach stimmen alle am Handy ab', async ({ browser }) => {
    const { host, guests } = await openWerwolf(browser);
    await host.getByRole('button', { name: 'Am Handy', exact: true }).click();
    await host.getByRole('button', { name: 'Seherin verringern' }).click();
    await host.getByRole('button', { name: 'Jäger erhöhen' }).click();
    await host.getByRole('button', { name: 'Spiel starten' }).click();
    const roles = await readRoles(guests);
    const at = (role: string) => ({ name: names[roles.indexOf(role)], page: guests[roles.indexOf(role)] });
    const [wolf, hunter] = [at('Werwolf'), at('Jäger')];
    const villagers = names.filter((_, i) => roles[i] === 'Dorfbewohner');

    await host.getByRole('button', { name: 'Überspringen' }).click();
    await host.getByRole('button', { name: 'Alle schlafen' }).click();
    await host.getByRole('button', { name: hunter.name, exact: true }).click();
    await host.getByRole('button', { name: `${hunter.name} ist das Opfer` }).click();

    // Erst die Ansage, dann der Schuss.
    await expect(host.getByText('Es wird Tag. Alle wachen auf.')).toBeVisible();
    await expect(hunter.page.getByText('Es ist Tag')).toBeVisible();
    await expect(hunter.page.getByText('Letzter Schuss')).toBeHidden();
    await host.getByRole('button', { name: 'Weiter' }).click();
    await expect(hunter.page.getByText('Letzter Schuss')).toBeVisible();
    // Schösse er auf jemanden aus dem Dorf, hätte der Wolf gewonnen. Also schießt er nicht.
    await host.getByRole('button', { name: 'Niemanden' }).click();

    await host.getByRole('button', { name: 'Abstimmung am Handy öffnen' }).click();
    for (const name of villagers) {
        const page = guests[names.indexOf(name)];
        await page.getByRole('button', { name: wolf.name, exact: true }).click();
    }
    await expect(host.getByText('2 von 3 haben gewählt')).toBeVisible();
    await expect(host.getByText(`Es fehlt noch: ${wolf.name}`)).toBeVisible();
    await wolf.page.getByRole('button', { name: 'Enthaltung' }).click();
    await expect(host.getByText('3 von 3 haben gewählt')).toBeVisible();
    await host.getByRole('button', { name: 'Auswerten' }).click();
    await expect(wolf.page.getByText(`${wolf.name}: Enthaltung`)).toBeVisible();
    await host.getByRole('button', { name: `${wolf.name} hängen` }).click();
    await host.getByRole('button', { name: 'Ergebnis zeigen' }).click();
    for (const page of [host, ...guests]) await expect(page.getByText('Das Dorf gewinnt!')).toBeVisible();

    // Noch eine Runde: gleiche Rollen, gleiche Regeln.
    await host.getByRole('button', { name: 'Noch eine Runde' }).click();
    await expect(host.getByRole('button', { name: 'Spiel starten' })).toBeEnabled();
    await expect(host.getByRole('button', { name: 'Am Handy', exact: true })).toHaveAttribute('aria-pressed', 'true');
});
