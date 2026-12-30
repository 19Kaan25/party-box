import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import useInstallPrompt from './useInstallPrompt';

const VAPID_PUBLIC_KEY: string | undefined = import.meta.env.VITE_VAPID_PUBLIC_KEY;

/** `install`: Safari auf dem iPhone kann Mitteilungen nur vom Home-Bildschirm aus. */
export type PushStatus = 'on' | 'ask' | 'blocked' | 'install' | 'unsupported';

export function pushStatus({ supported, permission, saveFailed, iosBrowser }: {
    supported: boolean; permission: NotificationPermission; saveFailed: boolean; iosBrowser: boolean;
}): PushStatus {
    if (iosBrowser) return 'install';
    if (!supported) return 'unsupported';
    if (permission === 'denied') return 'blocked';
    return permission === 'granted' && !saveFailed ? 'on' : 'ask';
}

/** Push-APIs erwarten den Server-Schluessel als Bytes, VAPID liefert base64url. */
function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
    const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

const sameKey = (a: ArrayBuffer | null, b: Uint8Array) =>
    !!a && a.byteLength === b.length && new Uint8Array(a).every((byte, i) => byte === b[i]);

/** Meldet dieses Geraet beim Server an und erneuert ein fehlendes oder veraltetes Abo. */
async function saveSubscription(key: string): Promise<void> {
    // `ready` wartet ohne Service Worker (Dev-Server, privater Modus) fuer immer.
    const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Kein Service Worker')), 10_000)),
    ]);
    const bytes = keyBytes(key);
    let sub = await reg.pushManager.getSubscription();
    // Ein Abo mit altem Schluessel nimmt der Push-Dienst nicht mehr an.
    if (sub && !sameKey(sub.options.applicationServerKey, bytes)) {
        await sub.unsubscribe();
        sub = null;
    }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
    const { endpoint, keys } = sub.toJSON();
    if (!endpoint || !keys) throw new Error('Unvollständiges Push-Abo');
    const { error } = await supabase.rpc('save_push_subscription', { p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth });
    if (error) throw error;
}

/** Vor dem Abmelden: sonst kaemen Mitteilungen fuer den alten Account weiter hier an. Wirft nie. */
export async function removeSubscription(): Promise<void> {
    try {
        const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription();
        if (!sub) return;
        await supabase.rpc('delete_push_subscription', { p_endpoint: sub.endpoint });
        await sub.unsubscribe();
    } catch (err) {
        console.warn('Gerät konnte nicht von Mitteilungen abgemeldet werden:', err);
    }
}

/** Mitteilungen auf diesem Geraet, nur mit Account (Gaeste bekommen keine Einladungen). */
export default function usePushNotifications(user: { id: string; isAnonymous: boolean } | null) {
    const { isIOS, isStandalone } = useInstallPrompt();
    const supported = !!VAPID_PUBLIC_KEY && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    const [permission, setPermission] = useState<NotificationPermission>(() => supported ? Notification.permission : 'default');
    const [saveFailed, setSaveFailed] = useState(false);
    const [busy, setBusy] = useState(false);
    const accountId = user && !user.isAnonymous ? user.id : null;

    const save = useCallback(async () => {
        try {
            await saveSubscription(VAPID_PUBLIC_KEY!);
            setSaveFailed(false);
        } catch (err) {
            console.warn('Mitteilungen konnten nicht eingerichtet werden:', err);
            setSaveFailed(true);
        }
    }, []);

    // Erlaubnis schon da: bei jedem Start und nach jedem Anmelden still erneuern.
    useEffect(() => {
        if (supported && accountId && Notification.permission === 'granted') save();
    }, [supported, accountId, save]);

    /** Nur aus einem Tipp heraus aufrufen, sonst zeigt der Browser den Dialog nicht. */
    const enable = async () => {
        setBusy(true);
        try {
            const answer = await Notification.requestPermission();
            setPermission(answer);
            if (answer === 'granted') await save();
        } finally {
            setBusy(false);
        }
    };

    return {
        status: pushStatus({ supported, permission, saveFailed, iosBrowser: isIOS && !isStandalone }),
        saveFailed,
        busy,
        enable,
    };
}

export type Push = ReturnType<typeof usePushNotifications>;
