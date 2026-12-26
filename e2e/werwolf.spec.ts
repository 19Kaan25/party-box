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

test('Werwolf, jeder sein Handy: Der Erzähler wird durch Nacht und Tag geführt, das Dorf gewinnt', async ({ browser }) => {
    const host = await openPlayer(browser, 'Hosti');
    await host.getByRole('button', { name: 'Neue Lobby erstellen' }).click();
    const codeHeading = host.getByRole('heading', { level: 2, name: /^[A-Z0-9]{4}$/ });
    await expect(codeHeading).toBeVisible();
    const code = (await codeHeading.textContent())!.trim();

    const names = ['Berta', 'Cem', 'Dana', 'Emil'];
    const guests = await Promise.all(names.map((name) => openPlayer(browser, name)));
    for (const guest of guests) {
        await guest.getByPlaceholder('z. B. K7RM').fill(code);
        await guest.getByRole('button', { name: 'Beitreten' }).click();
    }
    await expect(host.getByRole('heading', { name: 'Spieler (5)' })).toBeVisible();

    // Voreingestellt sind Werwolf, Dorfbewohner, Seherin; für vier Mitspieler ein Dorfbewohner mehr.
    await host.getByRole('heading', { name: 'Werwolf', level: 4 }).click();
    await host.getByText('Dorfbewohner', { exact: true }).locator('xpath=../..').getByRole('button', { name: '+' }).click();
    await host.getByRole('button', { name: 'Spiel starten' }).click();

    // Jedes Handy kennt seine Rolle.
    const roles = await Promise.all(guests.map(async (guest) => {
        await expect(guest.getByText('Deine geheime Rolle')).toBeVisible();
        return (await guest.getByRole('heading', { level: 3 }).first().textContent())!.trim();
    }));
    const wolf = names[roles.indexOf('Werwolf')];
    const villager = names[roles.indexOf('Dorfbewohner')];

    // Nacht: Seherin, Werwölfe. Erst am Morgen erfährt das Opfer, dass es tot ist.
    await host.getByRole('button', { name: 'Alle schlafen' }).click();
    await expect(host.getByText('Seherin, wach auf.')).toBeVisible();
    await host.getByRole('button', { name: wolf, exact: true }).click();
    await expect(host.getByText('👎 Daumen runter')).toBeVisible();
    await host.getByRole('button', { name: 'Weiter' }).click();
    await host.getByRole('button', { name: villager, exact: true }).click();
    await host.getByRole('button', { name: `${villager} ist das Opfer` }).click();
    await expect(host.getByText(`Gestorben ist: ${villager}.`)).toBeVisible();
    await expect(guests[names.indexOf(villager)].getByText('Du bist tot.')).toBeVisible();

    // Tag: Das Dorf hängt den Werwolf und gewinnt, auf allen Handys.
    await host.getByRole('button', { name: 'Zur Abstimmung' }).click();
    await host.getByRole('button', { name: wolf, exact: true }).click();
    await host.getByRole('button', { name: `${wolf} hängen` }).click();
    for (const page of [host, ...guests]) await expect(page.getByText('Das Dorf gewinnt!')).toBeVisible();
});
