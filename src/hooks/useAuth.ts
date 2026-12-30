import { useState, useEffect, useCallback, useRef } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { parseHandle } from '../lib/handle';
import { removeSubscription } from './usePushNotifications';

/** Supabase-User plus die Firebase-Aliase, die Komponenten und Engines lesen. */
export type AppUser = User & { uid: string; isAnonymous: boolean };

/** Das eigene Profil in den alten Feldnamen (AuthMenu, ProfileModal, Engines). */
export interface UserData {
    id: string;
    name: string;
    username: string | null;
    discriminator: string | null;
    /** Kaan#1234, oder null solange kein Account besteht. */
    handle: string | null;
    avatarPath: string | null;
    photoURL: string | null;
}

/** Was Supabase als Fehler liefert: AuthError, PostgrestError oder ein normaler Error. */
export type ErrorLike = { code?: string; message?: string } | null | undefined;

const AVATAR_BUCKET = 'avatars';

/** Supabase braucht zu jedem Passwort eine E-Mail. Accounts ohne eigene bekommen diese unsichtbare. */
const HIDDEN_DOMAIN = '@konto.partybox.local';
/** Die selbst hinterlegte E-Mail, sonst null. */
export const ownEmail = (user: { email?: string } | null) =>
    user?.email && !user.email.endsWith(HIDDEN_DOMAIN) ? user.email : null;

/** Wie in public.set_account_email(). */
export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const EMAIL_WRONG = 'Bitte gib eine gültige E-Mail-Adresse ein.';

/** Muss mit der Pruefung in public.set_username() uebereinstimmen. */
export const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
export const MAX_DISPLAY_NAME = 20;

const LOGIN_WRONG = 'Name, E-Mail oder Passwort stimmt nicht.';

/**
 * Supabase-Auth-Fehler -> deutsche Meldung.
 *
 * Es wird primaer auf err.code gematcht (stabile Kennungen), nicht auf den
 * Meldungstext. Die frueher benutzte Textsuche /password/i machte aus JEDER
 * Meldung mit "password" ein "min. 6 Zeichen" -- also auch aus
 * Zeichenklassen-Anforderungen oder Rate-Limits, was in die Irre fuehrt.
 * Unbekanntes wird im Klartext durchgereicht statt umgedeutet.
 */
function mapAuthError(err: ErrorLike, kontext: string): string {
    const code = err?.code || '';
    const msg = err?.message || '';

    switch (code) {
        case 'email_exists':
        case 'user_already_exists':
            return 'Diese E-Mail-Adresse wird bereits verwendet.';
        case 'weak_password':
            // Die konkrete Anforderung steckt in der Originalmeldung und ist
            // wertvoller als eine pauschale Zahl.
            return `Passwort zu schwach: ${msg}`;
        case 'email_address_invalid':
        case 'validation_failed':
            return EMAIL_WRONG;
        case 'over_email_send_rate_limit':
            return 'Zu viele E-Mails in kurzer Zeit. Bitte warte eine Stunde und versuche es erneut.';
        case 'over_request_rate_limit':
            return 'Zu viele Versuche. Bitte warte einen Moment.';
        case 'same_password':
            return 'Das ist bereits dein aktuelles Passwort.';
        case 'invalid_credentials':
            return LOGIN_WRONG;
        case 'user_not_found':
            // Der lokal gespeicherte JWT zeigt auf einen Nutzer, den es
            // serverseitig nicht mehr gibt (z. B. nach einem Aufraeumen der
            // Datenbank). Die App holt sich automatisch eine neue anonyme
            // Sitzung -- ein Neuladen ist nicht noetig.
            return 'Deine Sitzung war abgelaufen. Es wurde eine neue angelegt — bitte versuche es noch einmal.';
        default:
            return `Fehler bei der ${kontext}: ${msg}`;
    }
}

/**
 * RPC-Fehler -> deutsche Meldung. Bewusst getrennt von mapAuthError:
 * GoTrue liefert stabile err.code-Kennungen, PostgREST dagegen legt das
 * UPPER_SNAKE-Token der `raise exception` in err.message und setzt code
 * pauschal auf P0001. Ein gemeinsamer switch(code) wuerde die Tokens
 * deshalb nie treffen.
 */
function mapRpcError(err: ErrorLike, fallback: string): string {
    const msg = err?.message || '';
    if (isStaleSession(err)) return 'Deine Sitzung war ungültig. Bitte lade die Seite neu.';
    if (msg.includes('USERNAME_INVALID')) {
        return 'Benutzername: 3–20 Zeichen, erlaubt sind Buchstaben, Ziffern und _.';
    }
    if (msg.includes('USERNAME_TAKEN')) {
        return 'Für diesen Namen ist kein Code mehr frei. Bitte wähle einen anderen.';
    }
    if (msg.includes('PROFILE_NOT_FOUND')) {
        return 'Dein Profil wurde nicht gefunden. Bitte lade die Seite neu.';
    }
    if (msg.includes('EMAIL_INVALID')) return EMAIL_WRONG;
    if (msg.includes('EMAIL_TAKEN')) return 'Diese E-Mail-Adresse wird bereits verwendet.';
    return fallback;
}

/** Handle in der Form Kaan#1234, oder null solange kein Account besteht. */
export function formatHandle(
    profile: { username?: string | null; discriminator?: string | null } | null | undefined,
): string | null {
    if (!profile?.username || !profile?.discriminator) return null;
    return `${profile.username}#${profile.discriminator}`;
}

/** Erkennt die verwaiste Sitzung an beiden Symptomen: der Auth-Fehler
 *  user_not_found und die Fremdschluessel-Verletzung 23503, die entsteht,
 *  wenn RPCs auf die fehlende profiles-Zeile stossen. */
export function isStaleSession(err: ErrorLike): boolean {
    return err?.code === 'user_not_found'
        || err?.code === '23503'
        || /sub claim in JWT does not exist/i.test(err?.message || '');
}

/** Storage-Pfad -> oeffentliche URL. Ohne Pfad null, damit die Komponenten
 *  ihren Initialen-Fallback zeigen (statt des nie existierenden
 *  /default-avatar.png, das bisher einen 404 pro Nutzer erzeugt hat). */
export function avatarUrl(path: string | null | undefined, updatedAt?: string | null): string | null {
    if (!path) return null;
    const { data } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path);
    if (!data?.publicUrl) return null;
    // Der Pfad bleibt beim Neu-Upload gleich -> Cache-Buster noetig.
    const v = updatedAt ? new Date(updatedAt).getTime() : '';
    return v ? `${data.publicUrl}?v=${v}` : data.publicUrl;
}

export default function useAuth() {
    const [user, setUser] = useState<AppUser | null>(null);
    const [userData, setUserData] = useState<UserData | null>(null);
    const [loading, setLoading] = useState(true);
    const [authActionLoading, setAuthActionLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // Wird true, wenn der Nutzer ueber einen Passwort-Reset-Link kommt.
    const [recoveryMode, setRecoveryMode] = useState(false);
    // Verhindert, dass sich Neuanmeldung und SIGNED_OUT-Handler gegenseitig
    // ausloesen und dabei zwei anonyme Nutzer anlegen.
    const reauthing = useRef(false);
    // Einmal-Token des Gastes: nimmt beim Anmelden seinen Platz in der Lobby mit.
    const handoffToken = useRef<string | null>(null);

    /** Verwaiste Sitzung verwerfen und frisch anonym anmelden. */
    const ensureAnonymous = useCallback(async () => {
        if (reauthing.current) return;
        reauthing.current = true;
        try {
            // scope 'local': der Server kann die Sitzung nicht mehr beenden,
            // weil der Nutzer dort gar nicht mehr existiert.
            await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
            const { error: err } = await supabase.auth.signInAnonymously();
            if (err) console.error('Neue anonyme Sitzung fehlgeschlagen:', err);
        } finally {
            reauthing.current = false;
        }
    }, []);

    const loadProfile = useCallback(async (uid: string): Promise<UserData | null> => {
        const { data, error: err } = await supabase
            .from('profiles')
            .select('id, display_name, username, discriminator, avatar_path, updated_at')
            .eq('id', uid)
            .maybeSingle();

        if (err) {
            console.error('Profil konnte nicht geladen werden:', err);
            return null;
        }
        if (!data) return null;

        // Alte Feldnamen beibehalten, damit AuthMenu/ProfileModal/Engines
        // unveraendert bleiben.
        const mapped: UserData = {
            id: data.id,
            name: data.display_name,
            username: data.username,
            discriminator: data.discriminator,
            handle: formatHandle(data),
            avatarPath: data.avatar_path,
            photoURL: avatarUrl(data.avatar_path, data.updated_at),
        };
        setUserData(mapped);
        return mapped;
    }, []);

    useEffect(() => {
        let active = true;

        const applySession = async (session: Session | null) => {
            if (!active) return;
            const currentUser = session?.user ?? null;

            // Vor setUser: Sobald die neue Identitaet gilt, sucht useLobby deren Mitgliedschaft.
            if (handoffToken.current && currentUser && !currentUser.is_anonymous) {
                const token = handoffToken.current;
                handoffToken.current = null;
                const { error: err } = await supabase.rpc('finish_lobby_handoff', { p_token: token });
                if (err) console.error('Platz in der Lobby konnte nicht mitgenommen werden:', err);
                if (!active) return;
            }

            // Kompatibilitaets-Alias: Komponenten und Engines lesen an 54
            // Stellen user.uid und user.isAnonymous (Firebase-Konvention).
            // Supabase liefert id / is_anonymous -- ohne diese Zuordnung
            // waere user.uid ueberall undefined und damit jeder
            // Spieler-Vergleich still falsch.
            setUser(currentUser
                ? { ...currentUser, uid: currentUser.id, isAnonymous: !!currentUser.is_anonymous }
                : null);

            if (currentUser) {
                // Das Profil legt der handle_new_user-Trigger an. Fuer anonyme
                // Nutzer faellt er auf 'Spieler' zurueck -- sinnvoller Default,
                // der Nickname vom Welcome-Screen ueberschreibt ihn spaeter.
                await loadProfile(currentUser.id);
            } else {
                setUserData(null);
            }
            setLoading(false);
        };

        supabase.auth.getSession().then(async ({ data }) => {
            if (!active) return;
            if (data.session) {
                // getSession() liest nur den lokalen Speicher und prueft nicht,
                // ob es den Nutzer serverseitig noch gibt. Erst getUser() fragt
                // den Server. Ohne diese Pruefung landet eine verwaiste Sitzung
                // in einer Sackgasse: die UI sieht angemeldet aus, aber jede
                // Aktion scheitert mit user_not_found bzw. 23503.
                const { error: userErr } = await supabase.auth.getUser();
                if (!active) return;
                if (userErr) {
                    console.warn('Gespeicherte Sitzung ist ungueltig, neue anonyme Anmeldung:', userErr.message);
                    await ensureAnonymous();
                    return;   // onAuthStateChange liefert die neue Session nach
                }
                await applySession(data.session);
            } else {
                const { error: err } = await supabase.auth.signInAnonymously();
                if (err) {
                    console.error('Anonyme Anmeldung fehlgeschlagen:', err);
                    setLoading(false);
                }
                // onAuthStateChange liefert die neue Session nach.
            }
        });

        const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
            if (event === 'PASSWORD_RECOVERY') setRecoveryMode(true);
            if (event === 'SIGNED_OUT') {
                // Nach dem Abmelden sofort wieder anonym, damit die App nie
                // ohne Identitaet dasteht. Waehrend ensureAnonymous() laeuft
                // nicht, sonst entstuenden zwei anonyme Nutzer.
                if (!reauthing.current) supabase.auth.signInAnonymously().catch(() => {});
                return;
            }
            applySession(session);
        });

        return () => {
            active = false;
            sub.subscription.unsubscribe();
        };
    }, [loadProfile, ensureAnonymous]);

    // -----------------------------------------------------------------
    // Anonym -> echter Account. updateUser() haengt Passwort und E-Mail an DIESELBE auth.uid():
    // Platz in der Lobby und Punkte bleiben erhalten. Der Benutzername steht vorher schon
    // (setUsername), damit der Schluesselbund den fertigen Name#1234 mitspeichert.
    // -----------------------------------------------------------------
    const register = async (password: string, email: string): Promise<boolean> => {
        if (!user) return false;
        if (email.trim() && !EMAIL_RE.test(email.trim())) { setError(EMAIL_WRONG); return false; }
        setAuthActionLoading(true);
        setError(null);
        try {
            const { error: err } = await supabase.auth.updateUser({ email: email.trim() || user.id + HIDDEN_DOMAIN, password });
            if (err) throw err;
            return true;
        } catch (err) {
            setError(mapAuthError(err as ErrorLike, 'Registrierung'));
            // Verwaiste Sitzung: sofort eine frische anonyme holen, damit der
            // naechste Versuch durchgeht statt erneut zu scheitern.
            if (isStaleSession(err as ErrorLike)) await ensureAnonymous();
            return false;
        } finally {
            setAuthActionLoading(false);
        }
    };

    /** Mit Name#1234 oder E-Mail. */
    const login = async (nameOrEmail: string, password: string): Promise<boolean> => {
        setAuthActionLoading(true);
        setError(null);
        try {
            const handle = parseHandle(nameOrEmail);
            let email: string | null = nameOrEmail.trim();
            if (handle) {
                const { data, error: err } = await supabase.rpc('login_email', {
                    p_username: handle.username, p_discriminator: handle.discriminator, p_password: password,
                });
                if (err) {
                    setError(err.message.includes('TOO_MANY_ATTEMPTS')
                        ? 'Zu viele Versuche. Bitte warte 15 Minuten.'
                        : mapRpcError(err, 'Anmelden hat nicht geklappt. Bitte versuche es erneut.'));
                    if (isStaleSession(err)) await ensureAnonymous();
                    return false;
                }
                email = data;
            } else if (!email.includes('@')) {
                setError('Zum Namen gehört der Code dahinter, zum Beispiel Kaan#1234.');
                return false;
            }
            if (!email) { setError(LOGIN_WRONG); return false; }

            if (user?.isAnonymous) {
                const { data, error: err } = await supabase.rpc('begin_lobby_handoff');
                // Kein Grund, die Anmeldung abzubrechen: ohne Token geht nur der Platz verloren.
                if (err) console.error('Platz in der Lobby konnte nicht vorgemerkt werden:', err);
                handoffToken.current = data;
            }
            const { error: err } = await supabase.auth.signInWithPassword({ email, password });
            if (err) throw err;
            return true;
        } catch (err) {
            handoffToken.current = null;
            setError(mapAuthError(err as ErrorLike, 'Anmeldung'));
            if (isStaleSession(err as ErrorLike)) await ensureAnonymous();
            return false;
        } finally {
            setAuthActionLoading(false);
        }
    };

    /** E-Mail nachtragen oder aendern, leer = entfernen. */
    const setEmail = async (email: string): Promise<boolean> => {
        setAuthActionLoading(true);
        setError(null);
        try {
            const { error: err } = await supabase.rpc('set_account_email', { p_email: email });
            if (err) { setError(mapRpcError(err, 'E-Mail konnte nicht gespeichert werden.')); return false; }
            await supabase.auth.refreshSession();   // die Sitzung kennt noch die alte Adresse
            return true;
        } finally {
            setAuthActionLoading(false);
        }
    };

    const requestPasswordReset = async (email: string): Promise<boolean> => {
        if (!EMAIL_RE.test(email)) { setError(EMAIL_WRONG); return false; }
        setAuthActionLoading(true);
        setError(null);
        try {
            const { error: err } = await supabase.auth.resetPasswordForEmail(email, {
                redirectTo: window.location.origin,
            });
            if (err) throw err;
            return true;
        } catch (err) {
            setError(mapAuthError(err as ErrorLike, 'Reset-Anforderung'));
            return false;
        } finally {
            setAuthActionLoading(false);
        }
    };

    const setNewPassword = async (password: string): Promise<boolean> => {
        setAuthActionLoading(true);
        setError(null);
        try {
            const { error: err } = await supabase.auth.updateUser({ password });
            if (err) throw err;
            setRecoveryMode(false);
            return true;
        } catch (err) {
            setError(mapAuthError(err as ErrorLike, 'Passwort-Änderung'));
            return false;
        } finally {
            setAuthActionLoading(false);
        }
    };

    /** newNickname und/oder newAvatarPath. Signatur wie bisher. */
    const updateUserProfile = async (newNickname: string | null, newAvatarPath: string | null) => {
        if (!user) return;
        const updates: { display_name?: string; avatar_path?: string } = {};
        if (newNickname) updates.display_name = newNickname.trim().slice(0, 20);
        if (newAvatarPath) updates.avatar_path = newAvatarPath;
        if (Object.keys(updates).length === 0) return;

        const { error: err } = await supabase
            .from('profiles')
            .update(updates)
            .eq('id', user.id);

        if (err) {
            console.error('Profil-Update fehlgeschlagen:', err);
            return;
        }
        await loadProfile(user.id);
    };

    /**
     * Profilbild entfernen. Eigene Funktion statt eines Sentinel-Werts in
     * updateUserProfile: dort filtert `if (newAvatarPath)` jedes Loeschen weg,
     * weil null und '' beide falsy sind -- genau deshalb liess sich das Bild
     * bisher aendern, aber nicht entfernen.
     */
    const removeAvatar = async (): Promise<boolean> => {
        if (!user) return false;
        setAuthActionLoading(true);
        try {
            const path = userData?.avatarPath;
            if (path) {
                // Fehlschlag hier ist nicht fatal: entscheidend ist, dass das
                // Profil nicht mehr darauf zeigt. Eine verwaiste Datei im
                // eigenen Ordner wird beim naechsten Upload ueberschrieben.
                const { error: rmErr } = await supabase.storage.from(AVATAR_BUCKET).remove([path]);
                if (rmErr) console.warn('Datei im Storage blieb liegen:', rmErr.message);
            }
            const { error: err } = await supabase
                .from('profiles').update({ avatar_path: null }).eq('id', user.id);
            if (err) throw err;
            await loadProfile(user.id);
            return true;
        } catch (err) {
            setError(mapRpcError(err as ErrorLike, 'Bild konnte nicht entfernt werden.'));
            return false;
        } finally {
            setAuthActionLoading(false);
        }
    };

    /** Benutzername setzen oder aendern. Der #Code wird serverseitig neu
     *  gewuerfelt -- er ist nicht waehlbar (sonst koennte man sich gezielt an
     *  eine fremde Wunschkombination heranarbeiten). */
    const setUsername = async (name: string): Promise<boolean> => {
        if (!user) return false;
        setAuthActionLoading(true);
        setError(null);
        try {
            const { error: err } = await supabase.rpc('set_username', { p_username: name });
            if (err) throw err;
            await loadProfile(user.id);
            return true;
        } catch (err) {
            setError(mapRpcError(err as ErrorLike, 'Benutzername konnte nicht gesetzt werden.'));
            if (isStaleSession(err as ErrorLike)) await ensureAnonymous();
            return false;
        } finally {
            setAuthActionLoading(false);
        }
    };

    const logOutUser = async () => {
        setAuthActionLoading(true);
        await removeSubscription();
        await supabase.auth.signOut();
        setAuthActionLoading(false);
    };

    return {
        user,
        userData,
        loading,
        authActionLoading,
        error,
        recoveryMode,
        register,
        login,
        setEmail,
        requestPasswordReset,
        setNewPassword,
        logOutUser,
        updateUserProfile,
        removeAvatar,
        setUsername,
        setError,
    };
}
