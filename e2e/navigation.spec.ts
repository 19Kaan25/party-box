import { expect, test } from '@playwright/test';

const GAMES = ['Stadt Land Fluss', 'Codenames', 'Werwolf', 'Wer bin ich?', 'Imposter', 'Finto', 'Activity', 'Tabu', 'Jeopardy'];

// Bewusst ein Test mit einer Sitzung: Supabase erlaubt nur 30 anonyme Anmeldungen pro Stunde.
test('Aus den Einstellungen jedes Spiels führt ein Tipp zurück zur Lobby', async ({ page }) => {
    let dialogs = 0;
    page.on('dialog', (dialog) => { dialogs += 1; dialog.accept(); });
    await page.addInitScript(() => {
        localStorage.setItem('install-banner-dismissed', '1');
    });
    await page.goto('/');
    const nameField = page.getByPlaceholder('z.B. PlayerOne');
    await expect(nameField).toHaveValue(/.+/);
    await nameField.fill('Hosti');
    await page.getByRole('button', { name: 'Neue Lobby erstellen' }).click();

    for (const game of GAMES) {
        await page.getByRole('heading', { name: game, level: 4 }).click();
        const back = page.getByRole('button', { name: 'Zur Lobby' });
        await expect(back).toBeVisible();
        // Die Lobby war gescrollt, die Einstellungen beginnen trotzdem oben.
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

        if (game === 'Activity') await page.getByRole('button', { name: 'Verstanden' }).click();
        await page.getByRole('button', { name: 'Spielmenü' }).click();
        await expect(page.getByRole('button', { name: /Zu den Spieleinstellungen/ })).toHaveCount(0);
        await page.keyboard.press('Escape');

        if (game === 'Codenames') {
            await page.getByRole('button', { name: 'Chef werden' }).first().click();
            await page.getByRole('button', { name: 'Spielfeld generieren' }).click();
            await page.getByRole('button', { name: 'Zurück: Teams' }).click();
            await expect(page.getByText('Hosti (Du)').first()).toBeVisible();
            await expect(page.getByRole('button', { name: 'Chef werden' })).toHaveCount(1);
        }
        await back.click();
        await expect(page.getByRole('heading', { name: 'Spieler (1)' })).toBeVisible();
    }
    expect(dialogs).toBe(0);
});
