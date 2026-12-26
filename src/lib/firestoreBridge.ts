/* =====================================================================
 *  ####  TRANSITIONAL — wird in Phase 1 (Imposter) entfernt  ####
 *
 *  Firestore-kompatibler Shim. Existiert AUSSCHLIESSLICH, damit die fuenf
 *  bestehenden Spiele-Engines in Phase 0b unveraendert weiterlaufen,
 *  waehrend Auth/Lobby/Presence bereits auf Supabase liegen.
 *
 *  Warum ueberhaupt ein Shim: die Engines schreiben an 35 Stellen direkt
 *  per updateDoc(doc(db, 'lobbies', code), {...}) -- nicht nur ueber die
 *  durchgereichte updateLobbyStatus-Funktion. Mit identischer Signatur
 *  aendert sich in jeder Engine nur die Import-Zeile.
 *
 *  Was hier NICHT passiert (bewusst, siehe docs/supabase-migration-plan.md):
 *    - keine Trennung der Geheimnisse
 *    - keine Host-Autorisierung
 *    - keine serverseitige Spiellogik
 *  Das ist Aufgabe der Phasen 1-5, Imposter zuerst.
 *
 *  Abbau in Phase 1: diese Datei loeschen, sobald jede Engine eigene RPCs
 *  aufruft. Serverseitiges Gegenstueck:
 *  supabase/migrations/20260730220000_phase0b_legacy_bridge.sql
 * ===================================================================== */

import { supabase } from './supabase';
import type { Json } from './database.types';
import type { ArrayUnionOp, LegacyPatch } from './legacyPatch';

// Vom Lobby-Hook gepflegt: der Shim kennt nur den Lobby-Code aus
// doc(db, 'lobbies', code) und braucht die UUID fuer die RPC.
interface ActiveLobby { id: string | null; code: string | null }
let activeLobby: ActiveLobby = { id: null, code: null };

export function setActiveLobby(lobby: { id: string; code: string } | null): void {
    activeLobby = lobby ? { id: lobby.id, code: lobby.code } : { id: null, code: null };
}

/**
 * Vom Lobby-Hook gesetzt: bekommt jeden Patch VOR dem RPC zu sehen und darf
 * ihn optimistisch anzeigen. Rueckgabe ist eine settle(ok)-Funktion, die nach
 * der Antwort aufgerufen wird. Siehe src/lib/legacyPatch.js.
 */
/** Gibt settle(ok) zurueck, das nach der Server-Antwort aufgerufen wird. */
export type PatchObserver = (patch: LegacyPatch) => (ok: boolean) => void;

let patchObserver: PatchObserver | null = null;

export function setPatchObserver(fn: PatchObserver | null): void {
    patchObserver = fn;
}

/** Platzhalter fuer das frueher durchgereichte Firestore-Handle. */
export const db = { __bridge: true };

/** Signatur-kompatibel zu Firestores doc(db, collection, id). */
export interface DocRef { collection: string; id: string }

export function doc(_db: unknown, collection: string, id: string): DocRef {
    return { collection, id };
}

/**
 * Signatur-kompatibel zu Firestores arrayUnion(...values).
 * Wird als Sentinel serialisiert und serverseitig in legacy_resolve_op()
 * aufgeloest -- als reiner JSON-Wert laesst sich die Operation nicht
 * ausdruecken.
 */
export function arrayUnion(...values: unknown[]): ArrayUnionOp {
    return { __op: 'arrayUnion', values };
}

/**
 * Schreibvorgaenge dieses Geraets gehen nacheinander raus. Gleichzeitig abgeschickt ueberholen sie
 * sich im Netz, und bei zwei schnellen Tipps gewann der aeltere Stand. Angezeigt wird trotzdem sofort.
 */
let lastWrite: Promise<void> = Promise.resolve();
/** Haengt eine Anfrage (Funkloch), darf sie die naechsten hoechstens so lange aufhalten. */
const MAX_WAIT_MS = 3000;

/**
 * Signatur-kompatibel zu Firestores updateDoc(ref, patch).
 * Reicht den Patch unveraendert an legacy_apply_patch weiter, das ihn auf
 * lobbies / lobby_members / games verteilt.
 */
export async function updateDoc(ref: DocRef | null | undefined, patch: LegacyPatch): Promise<void> {
    if (!ref || ref.collection !== 'lobbies') {
        throw new Error(`firestoreBridge: unerwartete Collection "${ref?.collection}"`);
    }
    if (!activeLobby.id) {
        throw new Error('firestoreBridge: keine aktive Lobby gesetzt');
    }
    // Der Shim schreibt immer in die aktive Lobby. Die Engines sprechen
    // ohnehin nur ihre eigene an (ref.id === activeLobby.code).
    const settle = patchObserver ? patchObserver(patch) : null;
    const lobbyId = activeLobby.id;
    const send = async () => {
        const { error } = await supabase.rpc('legacy_apply_patch', {
            p_lobby: lobbyId,
            // Patch-Werte sind JSON (arrayUnion wird als Objekt serialisiert).
            p_patch: patch as Json,
        });
        settle?.(!error);
        if (error) throw error;
    };
    const sent = lastWrite.then(send);
    lastWrite = Promise.race([
        sent.catch(() => {}),
        lastWrite.then(() => new Promise<void>((resolve) => { setTimeout(resolve, MAX_WAIT_MS); })),
    ]);
    return sent;
}
