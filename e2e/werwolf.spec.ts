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

    // Der Vorschlag für vier Mitspieler passt schon: Werwolf, Seherin, zwei Dorfbewohner.
    await host.getByRole('heading', { name: 'Werwolf', level: 4 }).click();
    await host.getByRole('button', { name: 'Spiel starten' }).click();

    // Jedes Handy kennt seine Rolle.
    const roles = await Promise.all(guests.map(async (guest) => {
        const card = guest.getByRole('button', { name: /^Deine Rolle/ });
        await card.focus();
        await guest.keyboard.down('Space');   // gedrückt halten
        const role = (await guest.locator('button h3').textContent())!.trim();
        await guest.keyboard.up('Space');
        return role;
    }));
    const wolf = names[roles.indexOf('Werwolf')];
    const villager = names[roles.indexOf('Dorfbewohner')];

    await expect(host.getByRole('heading', { name: 'Diese Rollen sind im Spiel' })).toBeVisible();
    await host.getByRole('button', { name: 'Weiter' }).click();

    // Nacht: Seherin, Werwölfe. Erst am Morgen erfährt das Opfer, dass es tot ist.
    await host.getByRole('button', { name: 'Alle schlafen' }).click();
    await expect(host.getByText('Seherin, wach auf.')).toBeVisible();
    await host.getByRole('button', { name: wolf, exact: true }).click();
    await expect(host.getByText('👎 Daumen runter')).toBeVisible();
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
