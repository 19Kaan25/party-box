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

/** Lobby mit allen Handys, Jeopardy geöffnet, „Auf Fernseher spielen“ an: Hosti moderiert, Tom ist der Fernseher. */
async function openTvSetup(browser: Browser, names: string[]) {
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
    await expect(host.getByRole('heading', { name: `Spieler (${names.length + 1})` })).toBeVisible();

    await host.getByRole('heading', { name: 'Jeopardy', level: 4 }).click();
    await host.getByRole('group', { name: 'Auf Fernseher spielen' }).getByRole('button', { name: 'An' }).click();
    await host.getByRole('group', { name: 'Fernseher-Handy' }).getByRole('button', { name: 'Tom' }).click();
    await host.getByRole('group', { name: 'Moderator-Handy' }).getByRole('button', { name: 'Hosti' }).click();
    await guests[0].setViewportSize({ width: 844, height: 390 });   // Fernseher-Handy quer
    return { host, tv: guests[0], others: guests.slice(1) };
}

const field = (page: Page) => page.getByRole('button', { name: /für 100$/ }).first();

test('Jeopardy am Fernseher: 2 Handys, 2 Gäste ohne Handy, Reinrufen', async ({ browser }) => {
    const { host, tv } = await openTvSetup(browser, ['Tom']);
    for (const guest of ['Oma', 'Opa']) {
        await host.getByPlaceholder('Name ohne Account...').fill(guest);
        await host.getByPlaceholder('Name ohne Account...').press('Enter');
        await expect(host.getByText(guest, { exact: true })).toBeVisible();
    }
    await host.getByRole('button', { name: 'Spiel starten' }).click();

    // Tom steht oben in der Liste und fängt an, der Moderator tippt für ihn.
    await expect(tv.getByText('Tom wählt')).toBeVisible();
    await field(host).click();
    await expect(tv.getByText('Tom antwortet')).toBeVisible();
    await expect(host.getByText('Lösung', { exact: true })).toBeVisible();
    const solution = (await host.locator('p.text-green-200').textContent())!;
    await expect(tv.getByText(solution, { exact: true })).toHaveCount(0);

    // Falsch: Oma ruft rein und liegt richtig.
    await host.getByRole('button', { name: 'Falsch' }).click();
    await expect(tv.getByText('Reinrufen!')).toBeVisible();
    await host.getByRole('group', { name: 'Wer war zuerst?' }).getByRole('button', { name: 'Oma' }).click();
    await expect(tv.getByText('Oma war zuerst')).toBeVisible();
    await expect(tv.getByText(solution, { exact: true })).toHaveCount(0);
    await host.getByRole('button', { name: 'Richtig' }).click();

    await expect(tv.getByText(solution, { exact: true })).toBeVisible();
    await expect(tv.getByText('+50')).toBeVisible();
    await expect(tv.getByText('-50').first()).toBeVisible();

    // Fester Reihenfolge nach ist Oma dran, weil sie in der Liste folgt.
    await host.getByRole('button', { name: 'Weiter' }).click();
    await expect(tv.getByText('Oma wählt')).toBeVisible();

    host.on('dialog', (dialog) => dialog.accept());
    await host.getByRole('button', { name: 'Spiel beenden' }).click();
    await expect(tv.getByText('Endergebnis')).toBeVisible();
});

test('Jeopardy am Fernseher: Teams mit eigenem Buzzer-Handy', async ({ browser }) => {
    const { host, tv, others } = await openTvSetup(browser, ['Tom', 'Berta', 'Cem']);
    await host.getByPlaceholder('Name ohne Account...').fill('Oma');
    await host.getByPlaceholder('Name ohne Account...').press('Enter');
    await host.getByRole('button', { name: 'Teams', exact: true }).click();
    await host.getByText('Weitere Regeln').click();
    await host.getByRole('button', { name: 'Buzzer am Handy' }).click();

    // Von Hand: Team wählen, dann die Namen antippen. Rot ist vorausgewählt.
    const chip = (name: string) => host.getByRole('button', { name, exact: true }).last();
    for (const name of ['Tom', 'Berta']) await chip(name).click();
    await host.getByRole('button', { name: /^Team Blau auswählen/ }).click();
    for (const name of ['Oma', 'Cem']) await chip(name).click();
    await expect(host.getByText('Ohne Team:')).toHaveCount(0);
    await host.getByRole('button', { name: 'Spiel starten' }).click();

    await expect(tv.getByText(/^Team (Rot|Blau) wählt$/)).toBeVisible();
    // Erst umschalten lassen: Im Setup heißt ein anderer Knopf auch „Teams“.
    await expect(host.getByText('Du moderierst')).toBeVisible();
    await host.getByRole('button', { name: 'Teams', exact: true }).click();
    await expect(host.getByRole('region', { name: 'Teams', exact: true })).toContainText('Oma');

    // Wer dran ist, ist ausgelost: das andere Team buzzert.
    const redStarts = await tv.getByText('Team Rot wählt').isVisible();
    const [berta, cem] = others;
    const [idle, buzzer, team] = redStarts ? [berta, cem, 'Team Blau'] : [cem, berta, 'Team Rot'];
    await field(host).click();
    await host.getByRole('button', { name: 'Falsch' }).click();
    await buzzer.getByRole('button', { name: 'BUZZ' }).click();
    await expect(tv.getByText(`${team} hat gebuzzert`)).toBeVisible();
    await expect(idle.getByRole('button', { name: 'BUZZ' })).toHaveCount(0);
    await host.getByRole('button', { name: 'Richtig' }).click();
    await expect(tv.getByText(`${team} hatte recht`)).toBeVisible();
});
