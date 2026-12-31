/** Findet `Name#1234`, auch mitten in einer eingefügten Nachricht oder im QR-Code. */
export function parseHandle(input: string | null | undefined): { username: string; discriminator: string } | null {
    // Ein Buchstabe davor (Müller#1234) gehört zum Namen, der Treffer wäre dann falsch.
    const m = /(?:^|[^\p{L}0-9_])([A-Za-z0-9_]{3,20})#([0-9]{4})(?![0-9])/u.exec(input ?? '');
    return m ? { username: m[1], discriminator: m[2] } : null;
}

const UMLAUTS: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue', ß: 'ss' };

/** Benutzername aus dem Nickname, oder '' wenn nichts Brauchbares übrig bleibt. */
export function suggestUsername(nickname: string | null | undefined): string {
    if (!nickname || nickname === 'Spieler') return '';   // „Spieler“ ist der Standardname neuer Profile
    const name = nickname.replace(/[äöüÄÖÜß]/g, (c) => UMLAUTS[c])
        .normalize('NFD').replace(/[^A-Za-z0-9_]/g, '').slice(0, 20);
    return name.length >= 3 ? name : '';
}
