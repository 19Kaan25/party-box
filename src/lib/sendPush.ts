import { supabase } from './supabase';

// Leer = derselbe Origin (Vercel). Die Firebase-Seite hat kein /api, dort muss die volle Vercel-URL stehen.
const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

export type PushKind = 'invite' | 'friend_request' | 'join_request';
/** `no_device`: Die Person hat Mitteilungen auf keinem Gerät eingeschaltet. */
export type PushResult = 'sent' | 'no_device' | 'failed';

/**
 * Mitteilung zu einer bereits angelegten Einladung oder Anfrage. Wirft nie: Die Einladung gilt
 * auch ohne Mitteilung und erscheint beim nächsten Öffnen der App.
 */
export async function sendPush(kind: PushKind, toUserId: string): Promise<PushResult> {
    try {
        const { data } = await supabase.auth.getSession();
        const res = await fetch(`${API_BASE}/api/send-push`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token}` },
            body: JSON.stringify({ kind, toUserId }),
        });
        if (!res.ok) return 'failed';
        // Ohne /api antwortet Firebase mit der Startseite und Status 200: json() wirft dann.
        const { sent, failed } = await res.json() as { sent: number; failed: number };
        return sent > 0 ? 'sent' : failed > 0 ? 'failed' : 'no_device';
    } catch {
        return 'failed';
    }
}
