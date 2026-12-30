import React, { useState, useRef } from 'react';
import { X, LogOut, Camera, Loader2, Trash2, Check } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { ownEmail, USERNAME_RE } from '../../hooks/useAuth';
import { FIELD, LINK, PRIMARY } from '../ui';
import PushCard from '../PushCard';
import Sheet from '../Sheet';
import CopyName from './CopyName';
import AvatarCropModal from './AvatarCropModal';
import FriendsPanel from '../friends/FriendsPanel';
import { InviteCard, JoinCard } from '../friends/RequestCards';

export default function ProfileModal({ authLogic, friendsLogic, inLobby, memberIds, push, initialTab = 'profil', onClose, onAcceptInvite }) {
    const {
        user, userData, updateUserProfile, removeAvatar, setUsername, setEmail,
        logOutUser, authActionLoading, error, setError,
    } = authLogic;

    const [tab, setTab] = useState(initialTab);
    const [isSaving, setIsSaving] = useState(false);
    const [uploadError, setUploadError] = useState('');
    const [nameDraft, setNameDraft] = useState('');
    const [editingName, setEditingName] = useState(false);
    const fileInputRef = useRef(null);

    const [renamed, setRenamed] = useState(false);
    const [emailDraft, setEmailDraft] = useState(null);   // null = nicht in Bearbeitung
    const email = ownEmail(user);

    const handle = userData?.handle;

    // Datei nicht sofort hochladen -- erst im Crop-Dialog den Ausschnitt
    // waehlen lassen, der ersetzt die alte automatische Verkleinerung
    // komplett (die entschied per object-cover unsichtbar, welcher Teil im
    // Kreis landet).
    const [cropFile, setCropFile] = useState(null);

    const handleFileSelected = (e) => {
        const file = e.target.files?.[0];
        if (file) setCropFile(file);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const uploadCroppedAvatar = async (blob) => {
        setCropFile(null);
        if (!user) return;

        setUploadError('');
        setIsSaving(true);
        try {
            // Storage-Policy erlaubt Schreiben nur im eigenen Ordner.
            const path = `${user.id}/avatar.webp`;
            const { error: err } = await supabase.storage
                .from('avatars')
                .upload(path, blob, { upsert: true, contentType: 'image/webp' });
            if (err) throw err;

            await updateUserProfile(null, path);
        } catch (err) {
            setUploadError(err.message || 'Upload fehlgeschlagen.');
        } finally {
            setIsSaving(false);
        }
    };

    const startEditName = () => {
        setError(null);
        setEmailDraft(null);
        setNameDraft(userData?.username || '');
        setEditingName(true);
    };

    const saveName = async () => {
        const ok = await setUsername(nameDraft.trim());
        if (ok) {
            setEditingName(false);
            setRenamed(true);
        }
    };

    const saveEmail = async (e) => {
        e.preventDefault();
        if (await setEmail(emailDraft)) setEmailDraft(null);
    };

    const removeEmail = () => {
        if (window.confirm('E-Mail entfernen? Ohne sie kannst du dein Passwort nicht zurücksetzen.')) setEmail('');
    };

    const problem = error && <p role="alert" className="mt-2 rounded-xl bg-red-500/15 p-3 text-red-200">{error}</p>;

    // Benutzername zuerst: der steht direkt daneben. Der Profilname ist bis
    // zur ersten Lobby der Trigger-Default "Spieler" -- ein "S" neben
    // "TestAnna#1314" sieht nach einem Fehler aus.
    const initial = (userData?.username || userData?.name || 'S').charAt(0).toUpperCase();
    const nameValid = USERNAME_RE.test(nameDraft.trim());

    return (
        <Sheet label="Profil" onClose={onClose}>
                <div className="flex border-b border-slate-700 py-2 pl-3 pr-14">
                    {[
                        ['profil', 'Profil', 0],
                        ['freunde', 'Freunde', friendsLogic?.incoming?.length || 0],
                        ['einladungen', 'Einladungen', (friendsLogic?.invites?.length || 0) + (friendsLogic?.joinRequests?.length || 0)],
                    ].map(([key, label, badge]) => (
                        <button
                            key={key}
                            onClick={() => { setTab(key); setError(null); }}
                            aria-pressed={tab === key}
                            className={`relative min-h-11 rounded-xl px-3 text-sm font-bold transition-colors ${tab === key ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'}`}
                        >
                            {label}
                            {badge > 0 && (
                                <span className="absolute -right-1 -top-1 inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold">
                                    {badge}
                                </span>
                            )}
                        </button>
                    ))}
                </div>

                <div className="overflow-y-auto p-5 sm:p-6">
                    {tab === 'profil' ? (
                        <>
                            <div className="flex flex-col items-center mb-6">
                                <div className="relative group cursor-pointer" onClick={() => fileInputRef.current?.click()}>
                                    {/* Frueher wurde hier /default-avatar.png geladen -- eine Datei,
                                        die es in public/ nie gab (404 fuer jeden Nutzer ohne Bild).
                                        Jetzt der gleiche Initialen-Fallback wie in der Spielerliste. */}
                                    {userData?.photoURL ? (
                                        <img
                                            src={userData.photoURL}
                                            alt="Profilbild"
                                            className="w-28 h-28 rounded-full object-cover border-4 border-slate-700 group-hover:border-indigo-500 transition-colors"
                                        />
                                    ) : (
                                        <div className="w-28 h-28 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-4xl font-bold text-white border-4 border-slate-700 group-hover:border-indigo-500 transition-colors">
                                            {initial}
                                        </div>
                                    )}
                                    <div className="absolute inset-0 bg-black/50 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                        <Camera size={26} className="text-white" />
                                    </div>
                                    {isSaving && (
                                        <div className="absolute inset-0 bg-slate-900/50 rounded-full flex items-center justify-center">
                                            <Loader2 className="animate-spin text-white" />
                                        </div>
                                    )}
                                </div>
                                <input type="file" ref={fileInputRef} onChange={handleFileSelected} accept="image/*" className="hidden" />

                                <div className="flex items-center gap-3 mt-3">
                                    <button
                                        onClick={() => fileInputRef.current?.click()}
                                        className="text-xs text-slate-400 hover:text-slate-200 font-medium underline"
                                    >
                                        Bild ändern
                                    </button>
                                    {userData?.avatarPath && (
                                        <button
                                            onClick={() => { if (window.confirm('Profilbild wirklich entfernen?')) removeAvatar(); }}
                                            disabled={authActionLoading}
                                            className="text-xs text-slate-500 hover:text-red-400 font-medium underline flex items-center gap-1"
                                        >
                                            <Trash2 size={12} /> Entfernen
                                        </button>
                                    )}
                                </div>
                                {uploadError && <p className="text-xs text-red-400 mt-2 text-center">{uploadError}</p>}
                            </div>

                            <section className="mb-6">
                                <h3 className="mb-1.5 font-bold">Benutzername</h3>
                                {editingName ? (
                                    <form onSubmit={(e) => { e.preventDefault(); if (nameValid) saveName(); }}>
                                        <input
                                            aria-label="Neuer Benutzername" value={nameDraft} onChange={(e) => setNameDraft(e.target.value)}
                                            maxLength={20} autoFocus autoComplete="off" autoCapitalize="none" spellCheck={false} className={FIELD}
                                        />
                                        <p className="mt-1.5 text-sm text-slate-300">
                                            3 bis 20 Buchstaben, Ziffern oder _. Der Code dahinter ändert sich mit, zum Anmelden gilt dann nur noch der neue Name.
                                        </p>
                                        {problem}
                                        <div className="mt-2 flex gap-2">
                                            <button type="submit" disabled={authActionLoading || !nameValid} className={PRIMARY}>Speichern</button>
                                            <button type="button" onClick={() => { setEditingName(false); setError(null); }} className={LINK}>Abbrechen</button>
                                        </div>
                                    </form>
                                ) : (
                                    <>
                                        {handle && <CopyName handle={handle} />}
                                        {renamed && <p role="status" className="mt-2 text-green-300">Gespeichert. Ab jetzt meldest du dich mit diesem Namen an.</p>}
                                        <button onClick={startEditName} className={`-ml-2 ${LINK}`}>{handle ? 'Ändern' : 'Festlegen'}</button>
                                    </>
                                )}
                            </section>

                            <section className="mb-6">
                                <h3 className="mb-1.5 font-bold">E-Mail</h3>
                                {emailDraft === null ? (
                                    <>
                                        {email && <p className="[overflow-wrap:anywhere]">{email}</p>}
                                        <button onClick={() => { setError(null); setEditingName(false); setEmailDraft(email ?? ''); }} className={`-ml-2 ${LINK}`}>
                                            {email ? 'Ändern' : 'E-Mail hinzufügen'}
                                        </button>
                                        {email && <button onClick={removeEmail} disabled={authActionLoading} aria-label="E-Mail entfernen" className={LINK}>Entfernen</button>}
                                        {!editingName && problem}
                                    </>
                                ) : (
                                    <form onSubmit={saveEmail} noValidate>
                                        <input
                                            type="email" aria-label="E-Mail" value={emailDraft} onChange={(e) => setEmailDraft(e.target.value)}
                                            autoFocus autoComplete="email" className={FIELD}
                                        />
                                        <p className="mt-1.5 text-sm text-slate-300">Nur damit kannst du dein Passwort zurücksetzen.</p>
                                        {problem}
                                        <div className="mt-2 flex gap-2">
                                            <button type="submit" disabled={authActionLoading || !emailDraft.trim()} className={PRIMARY}>Speichern</button>
                                            <button type="button" onClick={() => { setEmailDraft(null); setError(null); }} className={LINK}>Abbrechen</button>
                                        </div>
                                    </form>
                                )}
                            </section>

                            <div className="mb-6"><PushCard push={push} /></div>

                            <button
                                onClick={() => { onClose(); logOutUser(); }}
                                className="w-full bg-red-900/30 hover:bg-red-900/50 text-red-400 font-bold py-3 rounded-xl border border-red-900/50 transition-all flex items-center justify-center gap-2"
                            >
                                <LogOut size={18} /> Abmelden
                            </button>
                        </>
                    ) : tab === 'freunde' ? (
                        <FriendsPanel
                            friendsLogic={friendsLogic}
                            ownHandle={handle}
                            inLobby={inLobby}
                            memberIds={memberIds}
                            push={push}
                        />
                    ) : (
                        <div className="space-y-3">
                            {friendsLogic.joinRequests.map((r) => <JoinCard key={r.id} request={r} onRespond={friendsLogic.respondJoinRequest} />)}
                            {friendsLogic.invites.map((inv) => (
                                <InviteCard key={inv.id} invite={inv} inLobby={inLobby} onAccept={onAcceptInvite} onDecline={friendsLogic.declineInvite} />
                            ))}
                            {friendsLogic.joinRequests.length + friendsLogic.invites.length === 0 && <p className="text-slate-300">Keine offenen Einladungen.</p>}
                        </div>
                    )}
                </div>

            {cropFile && (
                <AvatarCropModal
                    file={cropFile}
                    onCancel={() => setCropFile(null)}
                    onConfirm={uploadCroppedAvatar}
                />
            )}
        </Sheet>
    );
}
