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
        await expect(guest.getByText('Der Host konfiguriert das Spiel...')).toBeVisible();
    }
    await host.getByRole('button', { name: 'Spiel starten' }).click();

    // Jeder deckt seine Rolle auf: genau ein Imposter, die anderen kennen dasselbe Wort.
    const roles: string[] = [];
    for (const page of [host, ...guests]) {
        await page.getByText('Klicken zum Aufdecken').click();
        const imposter = page.getByText('IMPOSTER', { exact: true });
        const innocent = page.getByText('UNSCHULDIG', { exact: true });
        await expect(imposter.or(innocent)).toBeVisible();
        roles.push(await imposter.isVisible()
            ? 'IMPOSTER'
            : (await page.getByText('Das Geheimwort lautet:').locator('xpath=following-sibling::div').textContent())!.trim());
    }

    expect(roles.filter((r) => r === 'IMPOSTER')).toHaveLength(1);
    const words = roles.filter((r) => r !== 'IMPOSTER');
    expect(words).toHaveLength(2);
    expect(words[0]).toBe(words[1]);
    expect(words[0]).not.toBe('');
});
