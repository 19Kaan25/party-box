/* =====================================================================
 *  Mitspielerliste fuer die Einzelgeraet-Modi.
 *
 *  Lobby-Mitglieder sind vorbelegt, Gaeste ohne Account lassen sich
 *  ergaenzen, entfernte Mitglieder kommen ueber "Nicht dabei" zurueck. Die
 *  Reihenfolge bestimmt, in welcher Richtung das Handy wandert.
 *
 *  Sortiert wird per Pointer Events, nicht per HTML5-Drag-and-Drop:
 *  mobile Browser feuern kein dragstart, und das hier ist handy-first.
 *  Die Chevron-Buttons bleiben als robuster Zweitweg.
 * ===================================================================== */

import React, { useState, useRef } from 'react';
import { Plus, X, GripVertical, ChevronUp, ChevronDown } from 'lucide-react';

import { SetupSection } from './SetupShell';
import { FIELD, ICON, SECONDARY } from './ui';
import { MAX_ROSTER, NAME_MAX, newGuestKey } from '../utils/roster';

function SortableRows({ items, myUserId, onReorder, onRemove, onCommit, badgeOf }) {
    const [dragKey, setDragKey] = useState(null);
    const [dragOffset, setDragOffset] = useState(0);
    const listRef = useRef(null);
    const dragInfo = useRef({ startY: 0, index: 0, startIndex: 0, rowHeight: 0 });

    // Zeilenabstand exakt messen: Abstand der ersten beiden Zeilen inklusive
    // Gap. Nur mit der reinen Zeilenhoehe liefe das Ziel nach ein paar Zeilen
    // auseinander.
    const measureRowHeight = () => {
        const rows = listRef.current?.children;
        if (!rows || rows.length === 0) return 56;
        if (rows.length > 1) {
            return rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().top;
        }
        return rows[0].getBoundingClientRect().height;
    };

    const handlePointerDown = (e, index) => {
        if (e.currentTarget.closest('fieldset')?.disabled) return;   // Mitspieler schauen nur zu, der Griff ist kein Knopf
        dragInfo.current = { startY: e.clientY, index, startIndex: index, rowHeight: measureRowHeight() };
        setDragKey(items[index].key);
        setDragOffset(0);
        // An der Liste festhalten, nicht am Griff: Der wandert beim Umsortieren im DOM und verlöre den Zeiger.
        listRef.current.setPointerCapture(e.pointerId);
    };

    const handlePointerMove = (e) => {
        if (!dragKey) return;
        const { index, rowHeight, startY } = dragInfo.current;
        const dy = e.clientY - startY;
        const steps = rowHeight > 0 ? Math.round(dy / rowHeight) : 0;
        const target = Math.max(0, Math.min(items.length - 1, index + steps));

        if (target !== index) {
            // Basislinie mitziehen, damit die Zeile unter dem Finger bleibt.
            const nextStartY = startY + (target - index) * rowHeight;
            dragInfo.current = { ...dragInfo.current, startY: nextStartY, index: target };
            // Waehrend des Ziehens nicht speichern -- das waere ein RPC pro
            // uebersprungener Zeile. Gesichert wird beim Loslassen.
            onReorder(index, target, false);
            setDragOffset(e.clientY - nextStartY);
        } else {
            setDragOffset(dy);
        }
    };

    const endDrag = () => {
        if (!dragKey) return;
        setDragKey(null);
        setDragOffset(0);
        // Nur sichern, wenn sich tatsaechlich etwas verschoben hat.
        if (dragInfo.current.index !== dragInfo.current.startIndex) onCommit(items);
    };

    return (
        <div ref={listRef} onPointerMove={handlePointerMove} onPointerUp={endDrag} onPointerCancel={endDrag} className="select-none space-y-2">
            {items.map((item, index) => {
                const isDragging = item.key === dragKey;
                const badge = badgeOf ? badgeOf(item) : null;
                return (
                    <div
                        key={item.key}
                        style={isDragging ? { transform: `translateY(${dragOffset}px)`, position: 'relative', zIndex: 20 } : undefined}
                        className={`flex items-center rounded-xl ${isDragging ? 'bg-slate-700 shadow-xl shadow-black/40' : 'bg-slate-800'}`}
                    >
                        <span
                            onPointerDown={(e) => handlePointerDown(e, index)}
                            style={{ touchAction: 'none' }}
                            title="Zum Sortieren ziehen"
                            className="flex h-12 w-9 shrink-0 cursor-grab items-center justify-center text-slate-400 active:cursor-grabbing"
                        >
                            <GripVertical size={18} />
                        </span>

                        <span className="w-6 shrink-0 text-sm tabular-nums text-slate-400">{index + 1}</span>

                        <div className="min-w-0 flex-1 py-2 leading-tight">
                            <p className="font-medium [overflow-wrap:anywhere]">
                                {item.name}
                                {item.userId === myUserId && <span className="text-slate-400"> (Du)</span>}
                            </p>
                            {(badge || !item.userId) && <p className="text-sm text-slate-400">{badge || 'Gast'}</p>}
                        </div>

                        <button type="button" onClick={() => onReorder(index, index - 1)} disabled={index === 0} aria-label={`${item.name} nach oben`} className={ICON}>
                            <ChevronUp size={18} />
                        </button>
                        <button type="button" onClick={() => onReorder(index, index + 1)} disabled={index === items.length - 1} aria-label={`${item.name} nach unten`} className={ICON}>
                            <ChevronDown size={18} />
                        </button>
                        <button type="button" onClick={() => onRemove(item.key)} aria-label={`${item.name} spielt nicht mit`} className={ICON}>
                            <X size={18} />
                        </button>
                    </div>
                );
            })}
            {items.length === 0 && (
                <p className="text-sm text-slate-400">Niemand ausgewählt.</p>
            )}
        </div>
    );
}

/**
 * onChange(nextRoster, save) -- save=false waehrend eines laufenden Drags,
 * damit nicht jede uebersprungene Zeile einen Schreibvorgang ausloest.
 */
export default function RosterPanel({ roster, players, myUserId, onChange, hint, badgeOf }) {
    const [guestInput, setGuestInput] = useState('');
    const full = roster.length >= MAX_ROSTER;

    const move = (from, to, save = true) => {
        if (to < 0 || to >= roster.length || from === to) return;
        const next = [...roster];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        onChange(next, save);
    };

    const addGuest = () => {
        const name = guestInput.trim().slice(0, NAME_MAX);
        if (!name || full) return;
        onChange([...roster, { key: newGuestKey(), name, userId: null }], true);
        setGuestInput('');
    };

    const missingMembers = players.filter((p) => !roster.some((r) => r.userId === p.id));

    return (
        <SetupSection
            title={`Mitspieler (${roster.length})`}
            hint={full ? `Mehr als ${MAX_ROSTER} gehen nicht.` : 'Gäste spielen mit, bekommen aber keine globalen Punkte.'}
        >
            <SortableRows
                items={roster}
                myUserId={myUserId}
                badgeOf={badgeOf}
                onReorder={move}
                onRemove={(key) => onChange(roster.filter((r) => r.key !== key), true)}
                onCommit={(items) => onChange(items, true)}
            />
            {hint && <p className="mt-2 text-sm text-slate-400">{hint}</p>}

            {missingMembers.length > 0 && (
                <>
                    <p className="mb-2 mt-4 text-sm text-slate-300">Nicht dabei, zum Aufnehmen antippen</p>
                    <div className="flex flex-wrap gap-2">
                        {missingMembers.map((p) => (
                            <button
                                key={p.id}
                                type="button"
                                disabled={full}
                                onClick={() => onChange([...roster, { key: p.id, name: p.name, userId: p.id }], true)}
                                className={`${SECONDARY} flex max-w-full items-center gap-1.5`}
                            >
                                <Plus size={18} className="shrink-0" />
                                <span className="min-w-0 [overflow-wrap:anywhere]">{p.name}</span>
                            </button>
                        ))}
                    </div>
                </>
            )}

            <div className="mt-4 flex gap-2">
                <input
                    type="text"
                    aria-label="Name des Gasts"
                    value={guestInput}
                    maxLength={NAME_MAX}
                    onChange={(e) => setGuestInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') addGuest(); }}
                    placeholder="Name ohne Account..."
                    className={FIELD}
                />
                <button type="button" onClick={addGuest} disabled={!guestInput.trim() || full} aria-label="Gast hinzufügen" className={`${ICON} h-12 bg-slate-800`}>
                    <Plus size={20} />
                </button>
            </div>
        </SetupSection>
    );
}
