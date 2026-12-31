/** Kopiert `text`. false, wenn der Browser es nicht zulässt. Direkt im Klick aufrufen, sonst sperrt das iPhone. */
export async function copyText(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        // Ohne HTTPS (Test im WLAN) gibt es navigator.clipboard nicht: über ein markiertes Feld kopieren.
        const field = document.createElement('textarea');
        field.value = text;
        field.readOnly = true;   // sonst klappt die Tastatur auf
        field.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px';
        document.body.append(field);
        field.focus();
        field.setSelectionRange(0, text.length);
        const ok = document.execCommand('copy');
        field.remove();
        return ok;
    }
}
