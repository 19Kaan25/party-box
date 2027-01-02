import { expect, test, type Browser, type Page } from '@playwright/test';

/** Eigener Browser-Kontext = eigene anonyme Sitzung, wie ein eigenes Handy. */
async function openPlayer(browser: Browser, nickname: string): Promise<Page> {
    const page = await (await browser.newContext()).newPage();
    // Wie ein Nutzer, der den Installations-Hinweis schon weggeklickt hat; sonst verdeckt er Knöpfe.
    await page.addInitScript(() => localStorage.setItem('install-banner-dismissed', '1'));
    await page.goto('/');
    const nameField = page.getByPlaceholder('z.B. PlayerOne');
    // Erst wenn die anonyme Anmeldung durch ist, ist das Profil (Vorbelegung) geladen.
    await expect(nameField).toHaveValue(/.+/);
    await nameField.fill(nickname);
    return page;
}

test('Host und zwei Spieler: Lobby, Beitritt per Code, Imposter verteilt die Rollen', async ({ browser }) => {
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

    // Realtime: alle sehen alle drei.
    for (const page of [host, ...guests]) {
        await expect(page.getByRole('heading', { name: 'Spieler (3)' })).toBeVisible();
    }

    await host.getByRole('heading', { name: 'Imposter', level: 4 }).click();
    for (const guest of guests) {
        await expect(guest.getByText('Der Host wählt aus und startet.')).toBeVisible();
    }
    await host.getByRole('button', { name: 'Spiel starten' }).click();

    // Jeder hält seine Karte gedrückt: genau ein Imposter mit Hilfswort, die anderen kennen dasselbe Wort.
    const words: string[] = [];
    let imposters = 0;
    for (const page of [host, ...guests]) {
        const card = page.getByRole('button', { name: /gedrückt halten/ });
        await card.hover();
        await page.mouse.down();
        const below = page.getByText(/^(Das ist das Geheimwort|Hilfswort: .+)$/);
        const big = (await below.locator('xpath=preceding-sibling::span').textContent())!.trim();
        expect(big).not.toBe('');
        if (await below.textContent() === 'Das ist das Geheimwort') words.push(big);
        else { expect(big).toBe('Imposter'); imposters += 1; }
        await page.mouse.up();
        await expect(card).toBeVisible();
    }
    expect(imposters).toBe(1);
    expect(words).toHaveLength(2);
    expect(words[0]).toBe(words[1]);

    // Die Zählung und die nächsten Schritte kommen bei allen an.
    for (const page of [host, ...guests]) await expect(page.getByText('3 von 3 haben geschaut')).toBeVisible();
    await host.getByRole('button', { name: 'Startspieler anzeigen' }).click();
    await host.getByRole('button', { name: 'Abstimmung öffnen' }).click();
    await guests[0].getByRole('button', { name: 'Hosti' }).click();
    await expect(guests[1].getByText('Es fehlen noch: Hosti, Cem')).toBeVisible();
});
