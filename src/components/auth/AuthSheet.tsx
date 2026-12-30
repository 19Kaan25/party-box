import { useState, type FormEvent, type ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import type useAuth from '../../hooks/useAuth';
import { USERNAME_RE } from '../../hooks/useAuth';
import type { Push } from '../../hooks/usePushNotifications';
import { suggestUsername } from '../../lib/handle';
import Sheet from '../Sheet';
import PushCard from '../PushCard';
import { FIELD, LINK, PRIMARY } from '../ui';
import CopyName from './CopyName';

export type AuthView = 'login' | 'register' | 'reset' | 'recovery';
const MIN_PASSWORD = 6;
const TITLES: Record<AuthView, string> = {
    login: 'Anmelden', register: 'Account erstellen', reset: 'Passwort vergessen', recovery: 'Passwort neu setzen',
};

interface Props {
    authLogic: ReturnType<typeof useAuth>;
    push: Push;
    nickname: string;
    view: AuthView;
    onView: (view: AuthView) => void;
    onClose: () => void;
    /** Angemeldet oder registriert und fertig. */
    onDone: () => void;
}

/** Anmelden, Registrieren, Passwort zurücksetzen. */
export default function AuthSheet({ authLogic, push, nickname, view, onView, onClose, onDone }: Props) {
    const { userData, authActionLoading: busy, error, setError } = authLogic;
    const [username, setUsername] = useState(() => userData?.username ?? suggestUsername(nickname));
    const [step, setStep] = useState<'name' | 'password' | 'done'>('name');
    const [login, setLogin] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [mailSent, setMailSent] = useState(false);

    const go = (next: AuthView) => { setError(null); setPassword(''); setMailSent(false); onView(next); };
    const onSubmit = (action: () => Promise<void>) => (e: FormEvent) => { e.preventDefault(); if (!busy) void action(); };

    const chooseName = onSubmit(async () => {
        const name = username.trim();
        // Derselbe Name noch einmal würde einen neuen Code würfeln.
        if (name === userData?.username || await authLogic.setUsername(name)) setStep('password');
    });
    const register = onSubmit(async () => { if (await authLogic.register(password, email)) setStep('done'); });
    const signIn = onSubmit(async () => { if (await authLogic.login(login, password)) onDone(); });
    const reset = onSubmit(async () => setMailSent(await authLogic.requestPasswordReset(email.trim())));
    const saveNew = onSubmit(async () => { if (await authLogic.setNewPassword(password)) onDone(); });

    const problem = error && <p role="alert" className="rounded-xl bg-red-500/15 p-3 text-red-200">{error}</p>;
    const handle = userData?.handle ?? '';
    const done = view === 'register' && step === 'done';

    return (
        <Sheet label={TITLES[view]} onClose={view === 'recovery' ? undefined : done ? onDone : onClose}>
            <div className="overflow-y-auto p-5 sm:p-6">
                <h2 className="mb-5 pr-10 font-display text-3xl font-extrabold">{done ? 'Dein Account ist fertig' : TITLES[view]}</h2>

                {view === 'register' && step === 'name' && (
                    <form onSubmit={chooseName} className={FORM}>
                        <Field label="Benutzername" hint="3 bis 20 Buchstaben, Ziffern oder _. Dahinter kommt ein Code, damit dich Freunde finden.">
                            <input value={username} onChange={(e) => setUsername(e.target.value)} maxLength={20} autoFocus
                                autoComplete="off" autoCapitalize="none" spellCheck={false} className={FIELD} />
                        </Field>
                        {problem}
                        <button type="submit" disabled={busy || !USERNAME_RE.test(username.trim())} className={PRIMARY}>Weiter</button>
                        <button type="button" onClick={() => go('login')} className={LINK}>Ich habe schon einen Account</button>
                    </form>
                )}

                {view === 'register' && step === 'password' && (
                    <form onSubmit={register} className={FORM}>
                        {/* Echtes Feld: Daraus nimmt der Schlüsselbund den Namen zum Passwort. */}
                        <Field label="Dein Name" hint="Damit meldest du dich an.">
                            <input value={handle} readOnly name="username" autoComplete="username" className={`${FIELD} font-mono text-xl font-bold`} />
                        </Field>
                        <PasswordField label="Passwort" value={password} onChange={setPassword} autoComplete="new-password" hint="Mindestens 6 Zeichen" autoFocus />
                        <Field label="E-Mail (freiwillig)" hint="Nur damit kannst du dein Passwort zurücksetzen.">
                            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={FIELD} />
                        </Field>
                        {problem}
                        <button type="submit" disabled={busy || password.length < MIN_PASSWORD} className={PRIMARY}>Account erstellen</button>
                        <button type="button" onClick={() => { setError(null); setStep('name'); }} className={LINK}>Namen ändern</button>
                    </form>
                )}

                {done && (
                    <div className={FORM}>
                        <CopyName handle={handle} />
                        <p className="text-slate-300">Damit meldest du dich an, und Freunde fügen dich damit hinzu.</p>
                        <PushCard push={push} once />
                        <button type="button" onClick={onDone} className={PRIMARY}>Fertig</button>
                    </div>
                )}

                {view === 'login' && (
                    <form onSubmit={signIn} className={FORM}>
                        <Field label="Name#1234 oder E-Mail">
                            <input value={login} onChange={(e) => setLogin(e.target.value)} name="username" autoFocus
                                autoComplete="username" autoCapitalize="none" spellCheck={false} className={FIELD} />
                        </Field>
                        <PasswordField label="Passwort" value={password} onChange={setPassword} autoComplete="current-password" />
                        {problem}
                        <button type="submit" disabled={busy || !login.trim() || !password} className={PRIMARY}>Anmelden</button>
                        <div className="flex flex-wrap justify-center gap-x-4">
                            <button type="button" onClick={() => go('register')} className={LINK}>Account erstellen</button>
                            <button type="button" onClick={() => go('reset')} className={LINK}>Passwort vergessen</button>
                        </div>
                    </form>
                )}

                {view === 'reset' && (
                    <form onSubmit={reset} className={FORM}>
                        <Field label="Deine E-Mail" hint="Das geht nur, wenn du in deinem Profil eine E-Mail hinterlegt hast. Ohne sie lässt sich das Passwort nicht zurücksetzen.">
                            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus autoComplete="email" className={FIELD} />
                        </Field>
                        {problem}
                        {mailSent && <p role="status" className="text-green-300">Falls zu dieser Adresse ein Account gehört, ist eine E-Mail unterwegs.</p>}
                        <button type="submit" disabled={busy || !email.includes('@')} className={PRIMARY}>E-Mail schicken</button>
                        <button type="button" onClick={() => go('login')} className={LINK}>Zurück zum Anmelden</button>
                    </form>
                )}

                {view === 'recovery' && (
                    <form onSubmit={saveNew} className={FORM}>
                        {handle && (
                            <Field label="Dein Name">
                                <input value={handle} readOnly name="username" autoComplete="username" className={`${FIELD} font-mono`} />
                            </Field>
                        )}
                        <PasswordField label="Neues Passwort" value={password} onChange={setPassword} autoComplete="new-password" hint="Mindestens 6 Zeichen" autoFocus />
                        {problem}
                        <button type="submit" disabled={busy || password.length < MIN_PASSWORD} className={PRIMARY}>Speichern</button>
                    </form>
                )}
            </div>
        </Sheet>
    );
}

const FORM = 'flex flex-col gap-4';

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
    return (
        <div>
            <label className="block font-bold">
                <span className="mb-1.5 block">{label}</span>
                {children}
            </label>
            {hint && <p className="mt-1.5 text-sm text-slate-300">{hint}</p>}
        </div>
    );
}

function PasswordField({ label, value, onChange, autoComplete, hint, autoFocus }: {
    label: string; value: string; onChange: (value: string) => void; autoComplete: string; hint?: string; autoFocus?: boolean;
}) {
    const [visible, setVisible] = useState(false);
    const Icon = visible ? EyeOff : Eye;
    return (
        <div className="relative">
            <Field label={label} hint={hint}>
                <input type={visible ? 'text' : 'password'} name="password" value={value} onChange={(e) => onChange(e.target.value)}
                    autoComplete={autoComplete} autoFocus={autoFocus} className={`${FIELD} pr-13`} />
            </Field>
            <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Eingabe verbergen' : 'Eingabe anzeigen'}
                className="absolute right-0.5 top-8 flex size-11 items-center justify-center text-slate-300 hover:text-white">
                <Icon size={20} />
            </button>
        </div>
    );
}
