import { expect, test, type Browser, type Page } from '@playwright/test';

/** Eigener Browser-Kontext = eigene anonyme Sitzung, wie ein eigenes Handy. */
async function openPlayer(browser: Browser, nickname: string, path = '/'): Promise<Page> {
    const page = await (await browser.newContext()).newPage();
    await page.addInitScript(() => localStorage.setItem('install-banner-dismissed', '1'));
    await page.goto(path);
    const nameField = page.getByPlaceholder('z.B. PlayerOne');
    await expect(nameField).toHaveValue(/.+/);
    await nameField.fill(nickname);
    return page;
}

// Anna kommt aus supabase/seed.sql. Der Host meldet sich an: Mit ihm muss auch die Partyleitung umziehen.
test('Registrieren und Anmelden in der Lobby: Platz, Nickname und Partyleitung bleiben', async ({ browser }) => {
    const host = await openPlayer(browser, 'Hosti');
    await host.getByRole('button', { name: 'Neue Lobby erstellen' }).click();
    const codeHeading = host.getByRole('heading', { level: 2, name: /^[A-Z0-9]{4}$/ });
    const code = (await codeHeading.textContent())!.trim();

    const guest = await openPlayer(browser, 'Gasti', `/?lobby=${code}`);
    await guest.getByRole('button', { name: 'Beitreten' }).click();
    await expect(host.getByRole('heading', { name: 'Spieler (2)' })).toBeVisible();

    const inLobby = async () => {
        for (const page of [host, guest]) {
            await expect(page.getByRole('heading', { name: 'Spieler (2)' })).toBeVisible();
            await expect(page.getByText('Hosti', { exact: true })).toBeVisible();
            await expect(page.getByText('Gasti', { exact: true })).toBeVisible();
        }
    };

    await guest.getByRole('button', { name: 'Registrieren' }).click();
    await guest.getByPlaceholder('Benutzername').fill('E2E_Gast');
    await guest.getByPlaceholder('E-Mail').fill(`e2e-${Date.now()}@partybox.local`);
    await guest.getByPlaceholder(/^Passwort/).fill('partybox-e2e');
    await guest.getByRole('button', { name: 'Konto erstellen' }).click();
    await expect(guest.getByRole('button', { name: /E2E_Gast#\d{4}/ })).toBeVisible();
    await inLobby();

    await host.getByRole('button', { name: 'Anmelden', exact: true }).click();
    await host.getByPlaceholder('E-Mail').fill('anna@partybox.local');
    await host.getByPlaceholder(/^Passwort/).fill('partybox-demo');
    await host.getByRole('button', { name: 'Jetzt anmelden' }).click();
    await expect(host.getByRole('button', { name: /Anna#1111/ })).toBeVisible();
    await inLobby();
    // Weiter Host, und die anderen bekommen seine Schritte mit.
    await host.getByRole('button', { name: 'Tabu' }).click();
    await expect(guest.getByRole('heading', { name: 'Tabu' })).toBeVisible();
    await host.getByRole('button', { name: 'Zur Lobby' }).click();
    await inLobby();
});
