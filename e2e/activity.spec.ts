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

test('Activity zu viert: Jeder weiß, was er tun soll, und nach dem Zug steht da, wer warum vorrückt', async ({ browser }) => {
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
    await expect(host.getByRole('heading', { name: 'Spieler (4)' })).toBeVisible();
    await host.getByRole('heading', { name: 'Activity', level: 4 }).click();

    // Beim ersten Mal erklärt jedes Handy das Spiel, danach nicht mehr von selbst.
    for (const page of all) {
        await expect(page.getByRole('dialog', { name: 'So geht Activity' })).toBeVisible();
        await page.getByRole('button', { name: 'Verstanden' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    await host.getByRole('button', { name: 'Neu mischen' }).click();
    await host.getByRole('button', { name: 'Spiel starten' }).click();

    // Wählen: genau einer ist dran, die anderen warten auf ihn.
    for (const page of all) await expect(page.getByRole('region', { name: 'Was passiert gerade?' })).toBeInViewport({ ratio: 1 });
    const chips = await Promise.all(all.map((page) => page.getByText('Du bist dran', { exact: true }).count()));
    expect(chips.reduce((a, b) => a + b)).toBe(1);
    const actor = all[chips.indexOf(1)];
    const others = all.filter((page) => page !== actor);
    for (const page of others) await expect(page.getByRole('heading', { name: /wählt, wie schwer es wird$/ })).toBeVisible();

    await actor.getByRole('button', { name: /Mittel/ }).click();
    for (const page of others) await expect(page.getByRole('heading', { name: /macht sich bereit$/ })).toBeVisible();
    await actor.getByRole('button', { name: 'Los' }).click();

    // Los: Wer rät, soll rufen. Wer Pause hat, erfährt auch das.
    await expect(others[0].getByRole('timer')).toBeVisible();
    await expect.poll(async () => (await Promise.all(others.map((p) => p.getByRole('heading', { name: /^Ruf laut, was/ }).count()))).reduce((a, b) => a + b)).toBeGreaterThan(0);

    // Auflösung: gewöhnliche Runde per „Erraten“, offene Runde per Teamwahl.
    const guessed = actor.getByRole('button', { name: 'Erraten' });
    const whoWon = actor.getByRole('button', { name: 'Team Rot', exact: true });
    await expect(guessed.or(whoWon)).toBeInViewport({ ratio: 1 });
    await guessed.or(whoWon).click();
    for (const page of all) {
        await expect(page.getByRole('heading', { name: 'Erraten!' })).toBeVisible();
        await expect(page.getByText('Der Begriff war')).toBeVisible();
        await expect(page.getByText(/^\+[2-6]$/).first()).toBeVisible();
        await expect(page.getByText('Als Nächstes:')).toBeVisible();
    }
    await host.getByRole('button', { name: 'Nächster Zug' }).click();
    await expect(host.getByRole('listitem').filter({ hasText: 'Wählen' })).toHaveAttribute('aria-current', 'step');

    // Regelverstoß: Beide Teams antworten verschieden, also wird der Durchgang wiederholt.
    const turnOf = async () => (await Promise.all(all.map((page) => page.getByText('Du bist dran', { exact: true }).count()))).indexOf(1);
    await expect.poll(turnOf).toBeGreaterThanOrEqual(0);
    const second = all[await turnOf()];
    await second.getByRole('button', { name: /Leicht/ }).click();
    await second.getByRole('button', { name: 'Los' }).click();
    const reportButtons = all.map((page) => page.getByRole('button', { name: 'Regelverstoß melden' }));
    await expect.poll(async () => (await Promise.all(reportButtons.map((b) => b.count()))).filter(Boolean).length).toBe(2);
    const reporter = all[(await Promise.all(reportButtons.map((b) => b.count()))).indexOf(1)];
    await reporter.getByRole('button', { name: 'Regelverstoß melden' }).click();
    await reporter.getByRole('button', { name: 'Sonstiges' }).click();
    await reporter.getByRole('button', { name: /^Verstoß/ }).click();
    await expect(second.getByText('hat geantwortet')).toBeVisible();
    await second.getByRole('button', { name: /^Kein Verstoß/ }).click();
    for (const page of all) await expect(page.getByText('Dieser Durchgang wird wiederholt, mit neuem Begriff.')).toBeVisible();
    await expect(second.getByText('Du bist dran', { exact: true })).toBeVisible();
});
