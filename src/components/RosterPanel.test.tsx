import { useState } from 'react';
import { beforeEach, expect, test, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { RosterEntry } from '../utils/roster';
import RosterPanel from './RosterPanel';

const ROW = 50;
const START: RosterEntry[] = ['Anna', 'Ben', 'Cem'].map((name) => ({ key: name, name, userId: name }));

function renderPanel(disabled = false) {
    const saved = vi.fn();
    function Holder() {
        const [roster, setRoster] = useState(START);
        return (
            <fieldset disabled={disabled}>
                <RosterPanel
                    roster={roster} players={[]} myUserId="Anna" hint="" badgeOf={undefined}
                    onChange={(next: RosterEntry[], save: boolean) => { setRoster(next); if (save) saved(next.map((r) => r.name)); }}
                />
            </fieldset>
        );
    }
    render(<Holder />);
    const grip = screen.getAllByTitle('Zum Sortieren ziehen')[0];
    return { saved, grip, list: grip.parentElement!.parentElement! };
}

beforeEach(() => {
    // jsdom misst nichts und kennt kein Festhalten des Zeigers.
    Element.prototype.setPointerCapture = vi.fn();
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
        return { top: [...(this.parentElement?.children ?? [])].indexOf(this) * ROW, height: ROW } as DOMRect;
    });
});

test('Ziehen über zwei Zeilen: festgehalten wird an der Liste, gespeichert wird einmal beim Loslassen', () => {
    const { saved, grip, list } = renderPanel();
    fireEvent.pointerDown(grip, { clientY: 0, pointerId: 1 });
    expect(vi.mocked(Element.prototype.setPointerCapture).mock.contexts).toEqual([list]);
    fireEvent.pointerMove(list, { clientY: ROW });
    fireEvent.pointerMove(list, { clientY: 2 * ROW });
    expect(saved).not.toHaveBeenCalled();
    fireEvent.pointerUp(list);
    expect(saved.mock.calls).toEqual([[['Ben', 'Cem', 'Anna']]]);
});

test('Mitspieler können nicht ziehen', () => {
    const { saved, grip, list } = renderPanel(true);
    fireEvent.pointerDown(grip, { clientY: 0, pointerId: 1 });
    fireEvent.pointerMove(list, { clientY: 2 * ROW });
    fireEvent.pointerUp(list);
    expect(saved).not.toHaveBeenCalled();
});
