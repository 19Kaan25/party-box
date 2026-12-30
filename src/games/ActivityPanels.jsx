import React, { useState } from 'react';
import { X, Pause, Play, Ban, Flag, Minus, Plus, Vote, Check, RotateCcw, ChevronDown, ShieldAlert } from 'lucide-react';
import { TYPE_INFO, TEAM_INFO } from './activityUi';
import { MAX_FALSE_REPORTS, OPEN_OWN, OPEN_OTHER, OPEN_ACTOR } from './activityLogic';
import { adjustLabel } from './activityGuide';

export function Modal({ title, onClose, children }) {
    return (
        <div className="fixed inset-0 z-[90] bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
            <div
                role="dialog"
                aria-modal="true"
                aria-label={title}
                className="w-full sm:max-w-lg max-h-[88vh] overflow-y-auto bg-slate-900 text-white border border-slate-700 rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between mb-4">
                    <h3 className="text-xl font-bold">{title}</h3>
                    <button onClick={onClose} aria-label="Schließen" className="p-2 rounded-lg hover:bg-slate-800"><X size={20} /></button>
                </div>
                {children}
            </div>
        </div>
    );
}

const RULE_ROWS = [
    ['DRAW', 'Zeichnung, Nicken bei richtigen Wortteilen', 'Sprechen, Gesten, Buchstaben, Zahlen'],
    ['MIME', 'Nur der eigene Körper', 'Sprechen, Geräusche, Gegenstände benutzen oder darauf zeigen'],
    ['EXPLAIN', 'Umschreiben mit Worten', 'Begriff, Wortteile, abgeleitete Formen und die 5 Tabu-Wörter'],
];

/** Was ist bei dieser Darstellungsart erlaubt, was verboten? */
export function RuleCard({ type }) {
    const [, ok, no] = RULE_ROWS.find(([t]) => t === type);
    const info = TYPE_INFO[type];
    return (
        <div className="rounded-2xl bg-slate-800 p-3 text-sm">
            <p className={`font-bold flex items-center gap-2 mb-1 ${info.text}`}><info.Icon size={16} aria-hidden /> {info.label}</p>
            <p><span className="text-green-400 font-bold">Erlaubt:</span> {ok}</p>
            <p><span className="text-red-400 font-bold">Verboten:</span> {no}</p>
        </div>
    );
}

/** Offene Runde: vor dem Start sieht jeder, worum es geht. */
export function OpenRoundCard({ team, teamName }) {
    const name = <b className={TEAM_INFO[team].text}>{teamName}</b>;
    const row = (who, points) => (
        <li className="flex items-center gap-3 rounded-xl bg-slate-900/60 px-3 py-2"><span className="min-w-0 flex-1">{who}</span><b className="shrink-0 text-2xl tabular-nums text-green-400">{points}</b></li>
    );
    return (
        <div className="rounded-2xl bg-slate-800 p-3 ring-2 ring-white/70 motion-safe:animate-[activity-pop_450ms_ease-out_both]">
            <p className="mb-2 font-bold">Wer es zuerst errät, bekommt die Felder:</p>
            <ul className="space-y-1.5">
                {row(name, `+${OPEN_OWN}`)}
                {row(<>Ein anderes Team<span className="block text-sm text-slate-300">{name} bekommt dann +{OPEN_ACTOR}</span></>, `+${OPEN_OTHER}`)}
            </ul>
            <p className="mt-2 text-sm text-slate-300">Leicht, Mittel oder Schwer ändert hier nichts an den Feldern.</p>
        </div>
    );
}

/** Kurzanleitung für Neulinge, einmal pro Gerät. */
export function IntroDialog({ three, onClose }) {
    const steps = [
        three
            ? ['Einer stellt dar, die anderen raten', 'Zu dritt spielt jeder für sich. Gezeichnet, vorgespielt oder erklärt wird je nachdem, auf welchem Feld die Figur steht.']
            : ['Einer stellt dar, sein Team rät', 'Gezeichnet, vorgespielt oder erklärt wird je nachdem, auf welchem Feld eure Figur steht.'],
        ['Schwerer bringt mehr', 'Wer dran ist, wählt Stufe 3, 4 oder 5. So viele Felder geht es vor, wenn der Begriff erraten wird.'],
        ['Wer zuerst im Ziel ist, gewinnt', 'Oben auf dem Handy steht immer, was gerade passiert und was du tun sollst.'],
    ];
    return (
        <Modal title="So geht Activity" onClose={onClose}>
            <ol className="space-y-4">
                {steps.map(([title, text], i) => (
                    <li key={title} className="flex gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white font-black text-slate-900">{i + 1}</span>
                        <span><b className="block text-lg leading-tight">{title}</b><span className="text-slate-300">{text}</span></span>
                    </li>
                ))}
            </ol>
            <div className="mt-5 flex justify-around">
                {Object.entries(TYPE_INFO).map(([key, info]) => (
                    <span key={key} className={`flex flex-col items-center gap-1 text-sm font-bold ${info.text}`}><info.Icon size={28} aria-hidden /> {info.label}</span>
                ))}
            </div>
            <button onClick={onClose} className="mt-6 w-full rounded-2xl bg-orange-500 py-4 text-lg font-black text-slate-950">Verstanden</button>
        </Modal>
    );
}

export function RulesDialog({ now, type, onClose }) {
    return (
        <Modal title="Hilfe" onClose={onClose}>
            <div className="space-y-3 text-sm">
                <div className={`rounded-2xl p-3 text-white ${TYPE_INFO[type].band}`}>
                    <p className="font-bold">Was passiert gerade?</p>
                    <p className="mt-1 text-lg font-black leading-tight">{now.title}</p>
                    <p className="mt-1">{now.hint}</p>
                </div>
                <h4 className="pt-2 text-base font-bold">Regeln</h4>
                {RULE_ROWS.map(([t]) => <RuleCard key={t} type={t} />)}
                <p className="text-slate-300">
                    Die Feldart, auf der eure Figur steht, bestimmt die Darstellung. Vor dem Ziehen wählt der
                    Darsteller die Schwierigkeit 3, 4 oder 5 — so viele Felder geht es bei Erfolg vor. Landet ihr
                    auf einem Feld mit einer fremden Figur, muss diese ein Feld zurück. Steht dort schon jemand,
                    rutscht auch der eins zurück.
                </p>
                <p className="text-slate-300">
                    <b>Offene Runde</b> (nur wenn eingeschaltet): alle Teams raten mit. Errät das eigene Team zuerst, gibt es {OPEN_OWN} Felder;
                    errät ein fremdes Team zuerst, bekommt es {OPEN_OTHER} und das Darsteller-Team {OPEN_ACTOR}.
                </p>
                <p className="text-slate-300">
                    <b>Ziel:</b> Sobald jemand im Ziel ist, endet das Spiel. Felder darüber hinaus zählen mit: Ziel +3
                    schlägt Ziel +1.
                </p>
                <p className="text-slate-300">
                    <b>Aufpasser</b> sehen die Karte mit, um auf die Regeln zu achten — sie raten nie mit. Sie
                    dürfen „Erraten" bestätigen, falls der Darsteller nicht ans Handy kommt.
                </p>
                <p className="text-slate-300">
                    <b>Regelverstoß</b> kann jeder Gegner melden, mit Grund. Die Zeit hält an, und nur die zwei
                    betroffenen Teams entscheiden: Verstoß, kein Verstoß oder wiederholen. Sind sie sich nicht einig,
                    wird wiederholt. Ohne Schiedsrichter entscheidet der Darsteller allein.
                    Wer {MAX_FALSE_REPORTS}× zu Unrecht meldet, verliert das Melderecht.
                </p>
                <p className="text-slate-300">
                    <b>Zeit um:</b> Wer die Karte sieht, hat noch 5 Sekunden für „Ja, erraten“, falls das Wort
                    rechtzeitig fiel. Eine Antwort genügt.
                </p>
            </div>
        </Modal>
    );
}

const VERDICTS = [
    ['VIOLATION', 'Verstoß', 'Kein Punkt, das nächste Team ist dran'],
    ['OK', 'Kein Verstoß', 'Weiter mit der Restzeit'],
    ['REPEAT', 'Wiederholen', 'Neuer Begriff, volle Zeit'],
];

/** Offene Meldung. Die zwei betroffenen Teams antworten je einmal, ohne Schiedsrichter nur der Darsteller. */
export function ReportPanel({ reason, teams, myTeam, alone, decides, onVote, onDecide }) {
    const mine = teams.find((t) => t.key === myTeam)?.vote;
    return (
        <div className="rounded-2xl bg-red-500/15 border border-red-500/50 p-4">
            <p className="font-bold text-red-200 flex items-center gap-2"><ShieldAlert size={18} className="shrink-0" aria-hidden /> Grund: {reason}</p>
            {alone && decides && (
                <div className="grid grid-cols-2 gap-2 mt-3">
                    <button onClick={() => onDecide(true)} className="py-3 rounded-xl bg-red-600 font-bold">Stimmt</button>
                    <button onClick={() => onDecide(false)} className="py-3 rounded-xl bg-slate-700 font-bold">Stimmt nicht</button>
                </div>
            )}
            {!alone && decides && (
                <>
                    <div className="mt-3 space-y-2">
                        {VERDICTS.map(([key, label, effect]) => (
                            <button
                                key={key}
                                onClick={() => onVote(key)}
                                aria-pressed={mine === key}
                                className={`block w-full rounded-xl border-2 px-4 py-2 text-left ${mine === key ? 'border-white bg-white text-slate-900' : 'border-slate-600 bg-slate-800'}`}
                            >
                                <span className="block font-bold">{label}</span>
                                <span className="block text-sm opacity-80">{effect}</span>
                            </button>
                        ))}
                    </div>
                    <p className="mt-3 text-sm text-slate-300">Tippen beide Teams dasselbe an, passiert genau das. Tippt ihr Verschiedenes an, wird der Durchgang wiederholt.</p>
                </>
            )}
            {!alone && (
                <ul className="mt-3 space-y-1 text-sm">
                    {teams.map(({ key, name, vote }) => (
                        <li key={key} className="flex items-center gap-2">
                            {vote ? <Check size={16} className="shrink-0 text-green-400" aria-hidden /> : <span className="size-4 shrink-0 rounded-full border-2 border-slate-500" aria-hidden />}
                            <span className="min-w-0 break-words"><b className={TEAM_INFO[key].text}>{name}</b> {vote ? 'hat geantwortet' : 'überlegt noch'}</span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

/** Offene Abstimmung (Schiedsrichter-Modus "Gruppe stimmt ab"). Blockiert das Spiel nicht. */
export function ProposalBanner({ proposal, me, players, onVote, nameOf }) {
    if (!proposal) return null;
    const ids = players.map((p) => p.id);
    const yes = ids.filter((id) => proposal.votes?.[id] === true).length;
    const no = ids.filter((id) => proposal.votes?.[id] === false).length;
    const mine = proposal.votes?.[me];
    return (
        <div className="rounded-2xl bg-indigo-500/15 border border-indigo-400/50 p-3">
            <p className="text-sm font-bold text-indigo-100 flex items-center gap-2"><Vote size={16} /> Abstimmung</p>
            <p className="text-sm text-slate-200 mt-1">{proposal.label}</p>
            <p className="text-xs text-slate-400 mt-1">vorgeschlagen von {nameOf(proposal.by)} · Ja {yes} / Nein {no} von {ids.length}</p>
            {mine === undefined ? (
                <div className="grid grid-cols-2 gap-2 mt-2">
                    <button onClick={() => onVote(true)} className="py-2 rounded-xl bg-green-600 font-bold">Ja</button>
                    <button onClick={() => onVote(false)} className="py-2 rounded-xl bg-slate-700 font-bold">Nein</button>
                </div>
            ) : (
                <p className="text-xs text-slate-300 mt-2 flex items-center gap-1"><Check size={12} /> Du hast mit {mine ? 'Ja' : 'Nein'} gestimmt.</p>
            )}
        </div>
    );
}

/** Zugeklappt, damit im Schiedsrichter-Menü nur offen steht, was man oft braucht. */
function Block({ title, open = false, children }) {
    return (
        <details open={open} className="group mb-3 rounded-2xl border border-slate-700 bg-slate-800 p-3">
            <summary className="flex min-h-8 cursor-pointer list-none items-center gap-2 text-sm font-bold [&::-webkit-details-marker]:hidden">
                {title} <ChevronDown size={18} className="ml-auto shrink-0 transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <div className="pt-3">{children}</div>
        </details>
    );
}

const STEP = 'flex size-11 shrink-0 items-center justify-center rounded-xl bg-slate-700 hover:bg-slate-600 disabled:opacity-40';

function Stepper({ label, value, change, min, max, less, more, onChange }) {
    return (
        <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 text-sm text-slate-300">{label}</span>
            <button onClick={() => onChange(change - 1)} disabled={value + change <= min} aria-label={less} className={STEP}><Minus size={16} /></button>
            <span className="w-16 text-center font-bold tabular-nums">{change ? <><span className="text-slate-400">{value} → </span>{value + change}</> : value}</span>
            <button onClick={() => onChange(change + 1)} disabled={value + change >= max} aria-label={more} className={STEP}><Plus size={16} /></button>
        </div>
    );
}

/** Erst alles einstellen, dann einmal speichern: sonst gäbe es für jedes Feld eine eigene Abstimmung. */
function AdjustBlock({ order, positions, goal, skipsLeft, teamName, voteMode, busy, onSave }) {
    // Änderungen statt Zielfelder: zieht inzwischen eine Figur, bleibt der Zug erhalten.
    const [pos, setPos] = useState({});
    const [skips, setSkips] = useState({});
    const summary = adjustLabel(pos, skips, teamName);
    return (
        <Block title="Felder und Überspringen anpassen">
            <div className="space-y-3">
                {order.map((k) => (
                    <div key={k} className="space-y-1.5">
                        <p className={`text-sm font-bold break-words ${TEAM_INFO[k].text}`}>{teamName(k)}</p>
                        <Stepper
                            label={`Feld (Ziel ${goal})`} value={positions[k] || 0} change={pos[k] || 0} min={0} max={goal + OPEN_OWN}
                            less={`${teamName(k)} ein Feld zurück`} more={`${teamName(k)} ein Feld vor`} onChange={(n) => setPos({ ...pos, [k]: n })}
                        />
                        {skipsLeft?.[k] >= 0 && (
                            <Stepper
                                label="Überspringen" value={skipsLeft[k]} change={skips[k] || 0} min={0} max={99}
                                less={`${teamName(k)} einmal weniger überspringen`} more={`${teamName(k)} einmal mehr überspringen`} onChange={(n) => setSkips({ ...skips, [k]: n })}
                            />
                        )}
                    </div>
                ))}
                {summary && <p className="text-sm text-slate-300">{summary}</p>}
                <button onClick={() => onSave({ pos, skips }, summary)} disabled={busy || !summary} className="w-full rounded-xl bg-orange-500 py-3 font-black text-slate-950 disabled:opacity-40">
                    {voteMode ? 'Zur Abstimmung stellen' : 'Speichern'}
                </button>
            </div>
        </Block>
    );
}

/**
 * Schiedsrichter-Werkzeug, nur für den Host. Technische Notfälle (Pause,
 * Abbruch, Spielende, Nachzügler) gibt es in jedem Modus; Korrekturen
 * direkt (HOST), als Abstimmung (VOTE) oder gar nicht (OFF).
 */
export function RefereePanel({
    onClose, mode, involved, turn, order, positions, goal, skipsLeft, falseReports, history, appliedN,
    players, three, proposal, teamName, nameOf, teamOf, resultLabel, resultNameOf,
    onCorrection, onPause, onResume, onAbort, onEnd, onAssign, repeat, onRepeat,
}) {
    const corrections = mode !== 'OFF';
    const voteMode = mode === 'VOTE';
    const busy = voteMode && !!proposal;
    const live = ['RUNNING', 'PAUSED'].includes(turn?.stage);
    const lastEntry = [...history].reverse().find((e) => !e.host && e.n === appliedN);
    const resultName = lastEntry && resultNameOf(lastEntry);
    // „Zeit abgelaufen“ hat keinen eigenen Knopf, es ist auch „Nicht erraten“.
    const isCurrent = (o) => o.kind === (lastEntry.kind === 'zeit' ? 'aufgegeben' : lastEntry.kind) && o.winner === (lastEntry.winner || null);
    const spectators = players.filter((p) => !teamOf(p.id));
    const btn = 'px-3 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-sm font-bold disabled:opacity-40';

    const resultOptions = lastEntry ? [
        ...(lastEntry.open || three
            ? order.filter((k) => !three || k !== lastEntry.team).map((k) => ({ kind: 'erraten', winner: k, label: `Erraten: ${teamName(k)}` }))
            : [{ kind: 'erraten', winner: null, label: 'Erraten' }]),
        { kind: 'aufgegeben', winner: null, label: 'Nicht erraten' },
        { kind: 'regelverstoss', winner: null, label: 'Regelverstoß' },
    ] : [];

    return (
        <Modal title="Schiedsrichter" onClose={onClose}>
            {involved && <p className="text-xs text-amber-300 mb-3">Du bist an diesem Versuch beteiligt.</p>}
            <p className="text-xs text-slate-400 mb-3">
                Modus: {mode === 'HOST' ? 'Host korrigiert' : voteMode ? 'Gruppe stimmt ab — Korrekturen werden zur Abstimmung gestellt' : 'Kein Schiedsrichter — nur Notfall-Werkzeuge'}
                {busy && ' · Eine Abstimmung läuft, neue Vorschläge müssen warten.'}
            </p>

            {repeat && (
                <button
                    onClick={() => window.confirm(repeat.live ? 'Diesen Durchgang neu starten? Es gibt einen neuen Begriff.' : 'Letzten Durchgang wiederholen? Alle Figuren gehen auf den Stand davor zurück.') && onRepeat()}
                    className="mb-3 flex w-full items-center gap-3 rounded-2xl bg-orange-500 p-4 text-left text-slate-950"
                >
                    <RotateCcw size={26} className="shrink-0" aria-hidden />
                    <span className="min-w-0">
                        <span className="block text-lg font-black leading-tight">{repeat.live ? 'Diesen Durchgang neu starten' : 'Letzten Durchgang wiederholen'}</span>
                        <span className="block text-sm font-medium break-words">{repeat.text}, neuer Begriff.{!repeat.live && ' Die Figuren gehen auf den Stand davor zurück.'}</span>
                    </span>
                </button>
            )}

            {corrections && lastEntry && !live && (
                <Block open title={`${resultName} ändern`}>
                    {!resultOptions.some(isCurrent) && <p className="mb-2 text-sm text-slate-300">Jetzt: {resultLabel[lastEntry.kind]}</p>}
                    <div className="flex flex-wrap gap-2">
                        {resultOptions.map((o) => (
                            <button
                                key={o.label}
                                disabled={busy || isCurrent(o)}
                                aria-pressed={isCurrent(o)}
                                onClick={() => window.confirm(`${resultName} auf „${o.label}“ ändern?${voteMode ? ' Darüber stimmt die Gruppe ab.' : ' Die Figuren werden neu gesetzt.'}`)
                                    && onCorrection('result', { kind: o.kind, winner: o.winner }, `${resultName} auf „${o.label}“ ändern`)}
                                className={`min-h-11 rounded-xl px-3 text-sm font-bold ${isCurrent(o) ? 'bg-white text-slate-900' : 'bg-slate-700 hover:bg-slate-600 disabled:opacity-40'}`}
                            >
                                {isCurrent(o) && <Check size={16} className="mr-1 inline" aria-hidden />}{o.label}{isCurrent(o) && ' (jetzt)'}
                            </button>
                        ))}
                    </div>
                </Block>
            )}

            <Block title="Laufender Versuch" open>
                <div className="flex flex-wrap gap-2">
                    <button onClick={onPause} disabled={turn?.stage !== 'RUNNING'} className={btn}><Pause size={14} className="inline mr-1" />Pausieren</button>
                    <button onClick={onResume} disabled={!(turn?.stage === 'PAUSED' && turn.hold)} className={btn}><Play size={14} className="inline mr-1" />Fortsetzen</button>
                    <button onClick={() => window.confirm('Versuch abbrechen? Niemand rückt vor.') && onAbort()} disabled={!turn || turn.stage === 'REVEAL' || !!turn.result} className={btn}>Abbrechen</button>
                    <button onClick={onEnd} className={btn}><Flag size={14} className="inline mr-1" />Mit Zwischenstand beenden</button>
                </div>
            </Block>

            {corrections && (
                <AdjustBlock
                    order={order} positions={positions} goal={goal} skipsLeft={skipsLeft} teamName={teamName} voteMode={voteMode} busy={busy}
                    onSave={(payload, label) => onCorrection('adjust', payload, label)}
                />
            )}

            {corrections && (
                <Block title="Melderecht">
                    <div className="space-y-1.5">
                        {players.filter((p) => teamOf(p.id)).map((p) => {
                            const banned = (falseReports[p.id] || 0) >= MAX_FALSE_REPORTS;
                            return (
                                <div key={p.id} className="flex items-center gap-2 text-sm">
                                    <span className="flex-1 truncate">{p.name} <span className="text-slate-500">({falseReports[p.id] || 0} Fehlmeldungen)</span></span>
                                    <button
                                        disabled={busy}
                                        onClick={() => window.confirm(`${p.name} ${banned ? 'wieder melden lassen' : 'das Melderecht entziehen'}?`) && onCorrection('ban', { id: p.id, banned: !banned }, `${p.name} ${banned ? 'darf wieder melden' : 'verliert das Melderecht'}`)}
                                        className={btn}
                                    >
                                        <Ban size={12} className="inline mr-1" />{banned ? 'Freigeben' : 'Sperren'}
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                </Block>
            )}

            {!three && spectators.length > 0 && (
                <Block open title="Nachzügler einem Team zuweisen">
                    {spectators.map((p) => (
                        <div key={p.id} className="flex items-center gap-2 flex-wrap mb-1.5">
                            <span className="text-sm flex-1 truncate">{p.name}</span>
                            {order.map((k) => (
                                <button key={k} onClick={() => onAssign(p.id, k)} className={`px-2.5 py-1.5 rounded-lg border ${TEAM_INFO[k].ring} text-xs font-bold ${TEAM_INFO[k].text}`}>
                                    {TEAM_INFO[k].label}
                                </button>
                            ))}
                        </div>
                    ))}
                </Block>
            )}

            <Block title="Protokoll">
                <div className="space-y-1 text-xs max-h-56 overflow-y-auto">
                    {[...history].reverse().map((e, i) => (
                        <p key={i} className={e.host ? 'text-amber-300' : 'text-slate-300'}>
                            {e.host ? `⚖ ${e.text}` : (
                                <>
                                    #{e.n} {teamName(e.team)} · {nameOf(e.actor)} · {TYPE_INFO[e.type]?.label}
                                    {e.word ? ` · „${e.word}"` : ''} → {resultLabel[e.kind]}{e.winner ? ` (${teamName(e.winner)})` : ''}
                                    {e.reports?.map((r, j) => <span key={j} className="block pl-3 text-slate-500">Meldung {nameOf(r.by)}: {r.reason} — {r.decision} ({r.decider})</span>)}
                                </>
                            )}
                        </p>
                    ))}
                    {history.length === 0 && <p className="text-slate-500">Noch nichts passiert.</p>}
                </div>
            </Block>
        </Modal>
    );
}
