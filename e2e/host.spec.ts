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

test('Handy des Hosts fällt im Spiel aus: ein Mitspieler übernimmt die Partyleitung', async ({ browser }) => {
    test.setTimeout(120_000);   // der Knopf kommt erst nach 30 s
    const host = await openPlayer(browser, 'Hosti');
    await host.getByRole('button', { name: 'Neue Lobby erstellen' }).click();
    const codeHeading = host.getByRole('heading', { level: 2, name: /^[A-Z0-9]{4}$/ });
    await expect(codeHeading).toBeVisible();
    const code = (await codeHeading.textContent())!.trim();

    const guest = await openPlayer(browser, 'Berta');
    await guest.getByPlaceholder('z. B. K7RM').fill(code);
    await guest.getByRole('button', { name: 'Beitreten' }).click();
    await expect(host.getByRole('heading', { name: 'Spieler (2)' })).toBeVisible();
    await host.getByRole('heading', { name: 'Imposter', level: 4 }).click();
    await expect(guest.getByText('Der Host konfiguriert das Spiel...')).toBeVisible();

    const claim = guest.getByRole('button', { name: 'Partyleitung übernehmen' });
    await expect(claim).toHaveCount(0);
    await host.context().close();
    await expect(claim).toBeVisible({ timeout: 75_000 });

    guest.on('dialog', (dialog) => dialog.accept());
    await claim.click();
    await expect(guest.getByRole('button', { name: 'Spiel starten' })).toBeVisible();
    await expect(claim).toHaveCount(0);
});
