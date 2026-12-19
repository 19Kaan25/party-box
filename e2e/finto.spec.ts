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

test('Finto: drei Spieler lügen, stimmen ab und sehen die Auflösung', async ({ browser }) => {
    const host = await openPlayer(browser, 'Hosti');
    await host.getByRole('button', { name: 'Neue Lobby erstellen' }).click();
    const codeHeading = host.getByRole('heading', { level: 2, name: /^[A-Z0-9]{4}$/ });
    await expect(codeHeading).toBeVisible();
    const code = (await codeHeading.textContent())!.trim();

    const guests = await Promise.all(['Berta', 'Cem'].map((name) => openPlayer(browser, name)));
    for (const guest of guests) {
        await guest.getByPlaceholder('z. B. K7RM').fill(code);
        await guest.getByRole('button', { name: 'Beitreten' }).click();
    }
    const all = [host, ...guests];
    for (const page of all) await expect(page.getByRole('heading', { name: 'Spieler (3)' })).toBeVisible();

    await host.getByRole('heading', { name: 'Finto', level: 4 }).click();
    await host.getByRole('button', { name: 'Spiel starten' }).click();

    // Jeder schreibt eine Lüge; Unsinn, der keine echte Antwort treffen kann.
    const names = ['Hosti', 'Berta', 'Cem'];
    for (const [i, page] of all.entries()) {
        await page.getByLabel('Deine Lüge').fill(`Testlüge ${names[i]}`);
        await page.getByRole('button', { name: /Abschicken/ }).click();
    }

    // Alle sehen dieselben Optionen; die eigene ist gesperrt. Jeder fällt auf den Nächsten rein.
    for (const [i, page] of all.entries()) {
        await expect(page.getByRole('button', { name: /Testlüge/ })).toHaveCount(3);
        await expect(page.getByRole('button', { name: new RegExp(`Testlüge ${names[i]}`) })).toBeDisabled();
        await page.getByRole('button', { name: `Testlüge ${names[(i + 1) % 3]}` }).click();
    }

    for (const page of all) {
        await expect(page.getByText('Die Wahrheit')).toBeVisible();
        await expect(page.getByText(/^Reingefallen:/)).toHaveCount(3);
    }
    // Jeder hat genau einen reingelegt: +2 für alle.
    await expect(host.getByText('+2')).toHaveCount(3);
});
