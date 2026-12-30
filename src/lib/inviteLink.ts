/** Einladungslink zur Lobby: `/?lobby=K7RM` füllt auf dem Startbildschirm den Code aus. */
export const inviteUrl = (code: string, origin = window.location.origin) => `${origin}/?lobby=${code}`;

export function codeFromUrl(search = window.location.search): string {
    const code = new URLSearchParams(search).get('lobby')?.toUpperCase() ?? '';
    return /^[A-Z0-9]{4}$/.test(code) ? code : '';
}

/** Nach dem Beitritt, sonst stünde der alte Code nach dem Verlassen wieder im Feld. */
export function clearCodeFromUrl() {
    const url = new URL(window.location.href);
    url.searchParams.delete('lobby');
    window.history.replaceState(null, '', url);
}

/** Teilt den Link über das Handy-Menü, sonst per Zwischenablage. `true` = in die Zwischenablage kopiert. */
export async function shareInvite(code: string): Promise<boolean> {
    const url = inviteUrl(code);
    try {
        if (navigator.share) {
            await navigator.share({ title: 'Party Box', text: `Komm in meine Lobby ${code}`, url });
            return false;
        }
        if (navigator.clipboard) {
            await navigator.clipboard.writeText(url);
            return true;
        }
    } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return false;   // Teilen abgebrochen
    }
    // Ohne HTTPS (Test im WLAN) gibt es beides nicht: Link zum Markieren anzeigen.
    window.prompt('Einladungslink', url);
    return false;
}
