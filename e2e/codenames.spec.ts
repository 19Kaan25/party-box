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

test('Codenames: Zwei Ermittler decken gleichzeitig auf, beide Karten zählen; der Attentäter beendet die Partie', async ({ browser }) => {
    const host = await openPlayer(browser, 'Hosti');
    await host.getByRole('button', { name: 'Neue Lobby erstellen' }).click();
    const codeHeading = host.getByRole('heading', { level: 2, name: /^[A-Z0-9]{4}$/ });
    await expect(codeHeading).toBeVisible();
    const code = (await codeHeading.textContent())!.trim();

    const guests = await Promise.all(['Berta', 'Cem', 'Dana', 'Emil'].map((name) => openPlayer(browser, name)));
    for (const guest of guests) {
        await guest.getByPlaceholder('z. B. K7RM').fill(code);
        await guest.getByRole('button', { name: 'Beitreten' }).click();
    }
    await expect(host.getByRole('heading', { name: 'Spieler (5)' })).toBeVisible();
    await host.getByRole('heading', { name: 'Codenames', level: 4 }).click();

    // Alle teilen sich gleichzeitig ein.
    const [berta, cem, dana, emil] = guests;
    await Promise.all([
        host.getByRole('button', { name: 'Chef werden, Team Rot' }).click(),
        berta.getByRole('button', { name: 'Ermittler werden, Team Rot' }).click(),
        cem.getByRole('button', { name: 'Ermittler werden, Team Rot' }).click(),
        dana.getByRole('button', { name: 'Chef werden, Team Blau' }).click(),
        emil.getByRole('button', { name: 'Ermittler werden, Team Blau' }).click(),
    ]);
    const start = host.getByRole('button', { name: 'Spiel starten' });
    await expect(start).toBeEnabled();
    await host.evaluate(() => { Math.random = () => 0; });   // Rot beginnt, nur dort sind zwei Ermittler
    await start.click();

    // Nur die Chefs sehen die Farben.
    const wordsOf = async (color: string) => (await host.getByRole('button', { name: new RegExp(`, ${color}$`) })
        .evaluateAll((cards) => cards.map((card) => card.getAttribute('aria-label')!))).map((label) => label.split(', ')[0]);
    await expect(host.getByRole('button', { name: /, rot$/ })).toHaveCount(9);
    await expect(berta.getByRole('group', { name: 'Spielfeld' })).toBeVisible();
    await expect(berta.getByRole('button', { name: /, rot$/ })).toHaveCount(0);
    const [first, second] = await wordsOf('rot');
    const [assassin] = await wordsOf('Attentäter');

    await host.getByRole('textbox', { name: 'Dein Hinweis' }).fill('Testhinweis');
    await host.getByRole('button', { name: 'Anzahl erhöhen' }).click();
    await host.getByRole('button', { name: 'Senden' }).click();

    const card = (page: Page, word: string) => page.getByRole('group', { name: 'Spielfeld' }).getByRole('button', { name: word, exact: true });
    await berta.getByRole('button', { name: `${first} vormerken` }).click();
    await expect(cem.getByText('Vorgemerkt von Berta')).toBeAttached();
    await expect(emil.getByText('Testhinweis 2').first()).toBeVisible();
    await expect(emil.getByText('Vorgemerkt von Berta')).toHaveCount(0);

    await card(berta, first).click();
    await card(cem, second).click();
    await Promise.all([berta, cem].map((page) => page.getByRole('button', { name: /aufdecken$/ }).click()));
    for (const page of [host, ...guests]) {
        await expect(page.getByLabel('Team Rot: noch 7 Karten')).toBeVisible();
        await expect(page.getByRole('status')).toContainText('noch 1 Karte');
    }

    await card(berta, assassin).click();
    await berta.getByRole('button', { name: /aufdecken$/ }).click();
    for (const page of [host, ...guests]) await expect(page.getByRole('heading', { name: 'Team Blau gewinnt!' })).toBeVisible();

    await host.getByRole('button', { name: 'Nochmal' }).click();
    await expect(emil.getByRole('button', { name: 'Du bist Ermittler, Team Blau' })).toBeVisible();
    await expect(start).toBeEnabled();
});
