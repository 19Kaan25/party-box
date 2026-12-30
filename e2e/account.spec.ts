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

async function createLobby(page: Page): Promise<string> {
    await page.getByRole('button', { name: 'Neue Lobby erstellen' }).click();
    return (await page.getByRole('heading', { level: 2, name: /^[A-Z0-9]{4}$/ }).textContent())!.trim();
}

/** Ab dem offenen Registrierungsfenster; liefert Name#1234. */
async function register(page: Page, username: string): Promise<string> {
    await page.getByLabel('Benutzername').fill(username);
    await page.getByRole('button', { name: 'Weiter' }).click();
    const handle = await page.getByLabel('Dein Name').inputValue();
    await page.getByLabel('Passwort', { exact: true }).fill('partybox-e2e');
    await page.getByRole('button', { name: 'Account erstellen' }).click();
    await expect(page.getByRole('heading', { name: 'Account erstellen' })).toBeHidden();
    return handle;
}

async function login(page: Page, nameOrEmail: string, password: string) {
    await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
    await page.getByLabel('Name#1234 oder E-Mail').fill(nameOrEmail);
    await page.getByLabel('Passwort', { exact: true }).fill(password);
    await page.getByLabel('Passwort', { exact: true }).press('Enter');
}

// Anna kommt aus supabase/seed.sql. Der Host meldet sich an: Mit ihm muss auch die Partyleitung umziehen.
test('Registrieren und Anmelden in der Lobby: Platz, Nickname und Partyleitung bleiben', async ({ browser }) => {
    const host = await openPlayer(browser, 'Hosti');
    const code = await createLobby(host);

    const guest = await openPlayer(browser, 'Gasti');
    await guest.getByLabel('Lobby-Code').fill(code);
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
    await register(guest, 'E2E_Gast');
    await expect(guest.getByRole('button', { name: /E2E_Gast#\d{4}/ })).toBeVisible();
    await inLobby();

    await login(host, 'anna@partybox.local', 'partybox-demo');
    await expect(host.getByRole('button', { name: /Anna#1111/ })).toBeVisible();
    await inLobby();
    // Weiter Host, und die anderen bekommen seine Schritte mit.
    await host.getByRole('button', { name: 'Tabu' }).click();
    await expect(guest.getByRole('heading', { name: 'Tabu' })).toBeVisible();
    await host.getByRole('button', { name: 'Zur Lobby' }).click();
    await inLobby();
});

test('Account ohne E-Mail, Freund werden, einladen, beitreten, E-Mail nachtragen und wieder anmelden', async ({ browser }) => {
    const mia = await openPlayer(browser, 'Mia');
    const tom = await openPlayer(browser, 'Tom');

    // Gäste kommen über „Einladen“ direkt zur Registrierung und danach zur Freundesliste, ohne die Lobby zu verlassen.
    const code = await createLobby(mia);
    await mia.getByRole('button', { name: 'Einladen' }).click();
    await register(mia, 'E2E_Mia');
    await expect(mia.getByLabel('Freund hinzufügen')).toBeVisible();

    await tom.getByRole('button', { name: 'Registrieren' }).click();
    const tomName = await register(tom, 'E2E_Tom');

    // Eine ganze Nachricht einfügen genügt; der andere nimmt auf der Karte an.
    await mia.getByLabel('Freund hinzufügen').fill(`Hey, füg mich hinzu: ${tomName}`);
    await mia.getByRole('button', { name: 'Anfragen' }).click();
    await expect(mia.getByRole('status')).toContainText(tomName);
    await tom.getByRole('button', { name: 'Annehmen' }).click();

    await mia.getByRole('dialog').getByRole('button', { name: 'Einladen', exact: true }).click();
    await expect(mia.getByRole('button', { name: 'Eingeladen' })).toBeDisabled();

    // „Mia“ ist vergeben: der Grund steht auf der Karte, samt Feld für einen anderen Namen.
    await tom.getByPlaceholder('z.B. PlayerOne').fill('Mia');
    const card = tom.locator('section', { hasText: `in die Lobby ${code} ein` });
    // Aus Versehen abgelehnt: Mia lädt einfach noch einmal ein.
    await card.getByRole('button', { name: 'Ablehnen' }).click();
    await expect(card).toBeHidden();
    const again = mia.getByRole('dialog').getByRole('button', { name: 'Einladen', exact: true });
    await expect(again).toBeEnabled({ timeout: 15_000 });
    await again.click();
    await card.getByRole('button', { name: 'Beitreten' }).click();
    await expect(card.getByRole('alert')).toContainText('bereits in der Lobby vergeben');
    await card.getByLabel('Nickname').fill('Tom');
    await card.getByRole('button', { name: 'Beitreten' }).click();
    await expect(tom.getByRole('heading', { name: 'Spieler (2)' })).toBeVisible();

    // Geht Tom ins Hauptmenü, steht er bei Mia sofort nicht mehr in einer Lobby und lässt sich neu einladen.
    const tomRow = mia.getByRole('dialog').locator('li', { hasText: tomName });
    await expect(tomRow).toContainText('in deiner Lobby');
    tom.once('dialog', (d) => d.accept());
    await tom.getByRole('button', { name: 'Lobby verlassen' }).click();
    await expect(tomRow).toContainText('online');
    await expect(tomRow.getByRole('button', { name: 'Einladen' })).toBeEnabled();

    // E-Mail nachtragen, abmelden, mit dem Namen und dann mit der E-Mail wieder anmelden.
    const email = `e2e-${Date.now()}@partybox.local`;
    const profile = tom.getByRole('button', { name: tomName });
    await profile.click();
    await tom.getByRole('button', { name: 'E-Mail hinzufügen' }).click();
    await tom.getByLabel('E-Mail', { exact: true }).fill('quatsch');
    await tom.getByRole('button', { name: 'Speichern' }).click();
    await expect(tom.getByRole('alert')).toContainText('gültige E-Mail');
    await tom.getByLabel('E-Mail', { exact: true }).fill(email);
    await tom.getByRole('button', { name: 'Speichern' }).click();
    await expect(tom.getByText(email)).toBeVisible();
    for (const nameOrEmail of [tomName, email]) {
        await tom.getByRole('button', { name: 'Abmelden' }).click();
        await login(tom, nameOrEmail, 'partybox-e2e');
        await profile.click();
    }
    tom.once('dialog', (d) => d.accept());
    await tom.getByRole('button', { name: 'E-Mail entfernen' }).click();
    await expect(tom.getByRole('button', { name: 'E-Mail hinzufügen' })).toBeVisible();
});
