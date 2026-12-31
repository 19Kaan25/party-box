import { expect, test, type Browser, type Page } from '@playwright/test';

/** Eigener Browser-Kontext = eigene anonyme Sitzung, wie ein eigenes Handy. */
async function openPlayer(browser: Browser, nickname: string): Promise<Page> {
    const page = await (await browser.newContext()).newPage();
    await page.addInitScript(() => localStorage.setItem('install-banner-dismissed', '1'));
    page.on('dialog', (d) => d.accept());   // „Runde für alle beenden?"
    await page.goto('/');
    const nameField = page.getByPlaceholder('z.B. PlayerOne');
    await expect(nameField).toHaveValue(/.+/);
    await nameField.fill(nickname);
    return page;
}

/**
 * Teams werden zufällig gemischt. Deshalb stimmt jeder dort ab, wo er darf (die Knöpfe
 * sieht nur, wer nicht im Team des Verfassers ist) — das Ergebnis hängt so nicht vom Los ab.
 */
test('Stadt Land Fluss im Teammodus: Ablehnung, Doppelt und Teamsumme', async ({ browser }) => {
    const host = await openPlayer(browser, 'Hosti');
    await host.getByRole('button', { name: 'Neue Lobby erstellen' }).click();
    const codeHeading = host.getByRole('heading', { level: 2, name: /^[A-Z0-9]{4}$/ });
    await expect(codeHeading).toBeVisible();
    const code = (await codeHeading.textContent())!.trim();

    const guests = await Promise.all(['Berta', 'Cem', 'Dana'].map((name) => openPlayer(browser, name)));
    for (const guest of guests) {
        await guest.getByPlaceholder('z. B. K7RM').fill(code);
        await guest.getByRole('button', { name: 'Beitreten' }).click();
    }
    const all = [host, ...guests];
    for (const page of all) await expect(page.getByRole('heading', { name: 'Spieler (4)' })).toBeVisible();

    await host.getByRole('heading', { name: 'Stadt Land Fluss', level: 4 }).click();
    await host.getByRole('button', { name: 'Teams', exact: true }).click();
    await expect(host.getByRole('button', { name: /^Team Rot auswählen/ })).toBeVisible();
    for (let i = 0; i < 2; i++) await host.getByRole('button', { name: 'Runden verringern' }).click();
    await host.getByRole('button', { name: 'Spiel starten' }).click();

    // Stadt füllen alle aus, Land und Fluss nur der Host (er beendet die Runde).
    const letterBox = host.getByText('Der Buchstabe ist').locator('xpath=following-sibling::div');
    await expect(letterBox).toHaveText(/^[A-Z]$/, { timeout: 15_000 });
    const L = (await letterBox.textContent())!.trim();
    const words: Record<string, string> = { Hosti: `${L}xq`, Berta: `${L}uv Nord`, Cem: `${L}uv`, Dana: `${L}zz` };
    for (const [i, page] of all.entries()) {
        await page.getByRole('textbox').first().fill(Object.values(words)[i]);
    }
    const finish = host.getByRole('button', { name: /Fertig!/ });
    await expect(finish).toBeDisabled();   // Land und Fluss fehlen noch
    await host.getByRole('textbox').nth(1).fill(`${L}and`);
    await host.getByRole('textbox').nth(2).fill(`${L === 'Q' ? 'X' : 'Q'}fluss`);
    await expect(finish).toBeDisabled();   // falscher Buchstabe
    await host.getByRole('textbox').nth(2).fill(`${L}fluss`);
    await finish.click();

    for (const page of all) await expect(page.getByRole('heading', { name: 'Stadt', level: 2 })).toBeVisible();

    for (const page of all) {
        // Hostis Antwort ablehnen, wo man darf
        const hostCard = page.getByRole('article', { name: 'Hosti' });
        const reject = hostCard.getByRole('button', { name: /Ungültig/ });
        if (await reject.isVisible()) await reject.click();

        // „Luv Nord" und „Luv" sind dieselbe Stadt: beide als doppelt markieren, wo man darf
        for (const name of ['Berta', 'Cem']) {
            const dup = page.getByRole('article', { name }).getByRole('button', { name: /Doppelt/ });
            if (await dup.isVisible()) await dup.click();
        }
    }

    await expect(host.getByRole('article', { name: 'Hosti' }).getByText('Ungültig', { exact: true })).toBeVisible();
    // 3 Anwesende außer dem Verfasser, 3 nötig → jeweils 3/3
    await expect(host.getByRole('article', { name: 'Berta' }).getByRole('button', { name: /Doppelt 3\/3/ })).toBeVisible();
    await expect(guests[0].getByRole('article', { name: 'Berta' }).getByText('Doppelt', { exact: true })).toBeVisible();

    for (const step of ['Weiter: Land', 'Weiter: Fluss', 'Zur Rundenwertung']) {
        await host.getByRole('button', { name: step }).click();
    }

    // Stadt: Hosti 0, Berta und Cem je 5, Dana 10; dazu Hosti 2 × 20 für Land und Fluss → zusammen 60
    const chip = (name: string, pts: number) => guests[2].getByText(new RegExp(`^${name}( \\(Du\\))? \\+${pts}$`));
    await expect(chip('Hosti', 40)).toBeVisible();
    await expect(chip('Berta', 5)).toBeVisible();
    await expect(chip('Cem', 5)).toBeVisible();
    await expect(chip('Dana', 10)).toBeVisible();

    const teamTotals = await Promise.all(['Team Rot', 'Team Blau'].map(async (name) => {
        const text = await guests[2].getByRole('region', { name }).innerText();
        return Number(text.match(/\+(\d+)/)![1]);
    }));
    expect(teamTotals[0] + teamTotals[1]).toBe(60);

    // letzte Runde: kein „Spiel abbrechen“ mehr
    await expect(host.getByRole('button', { name: 'Spiel abbrechen' })).toHaveCount(0);
    await host.getByRole('button', { name: 'Zu den Endergebnissen' }).click();
    for (const page of all) await expect(page.getByRole('heading', { name: 'Endergebnisse' })).toBeVisible();

    // Neues Spiel: zurück in die Einstellungen der gerade gespielten Partie
    await host.getByRole('button', { name: 'Neues Spiel' }).click();
    for (const page of all) await expect(page.getByRole('button', { name: 'Spiel starten' })).toBeVisible();
    await expect(host.getByRole('group', { name: 'Runden' }).getByText('1', { exact: true })).toBeVisible();
    await expect(host.getByRole('button', { name: /^Team Rot auswählen/ })).toBeVisible();
});
