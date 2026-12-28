import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FmcDialog } from '@fmc/ui/dialog';
import { stubPopover } from '@fmc/ui/testing';
import { FMC_TIP_CLOSE_MS, FMC_TIP_OPEN_MS, FmcTip } from './tip';

@Component({
  imports: [FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button id="save" type="button" [fmcTip]="text()">Save</button>
    <button id="other" type="button" fmcTip="Discards the changes">Cancel</button>
    <button id="icon" type="button" aria-label="Delete" fmcTip="Delete">
      <i aria-hidden="true"></i>
    </button>
    <button id="soft" type="button" aria-disabled="true" fmcTip="Sends the quote">Send</button>
    <button id="under" type="button" fmcTip="Keeps the message free" fmcTipPlacement="below">
      Keep
    </button>
    @if (extra()) {
      <button id="extra" type="button" fmcTip="Extra action">Extra</button>
    }
  `,
})
class Host {
  readonly text = signal<string | null | undefined>('Saves the changes and closes the card');
  readonly extra = signal(true);
}

@Component({
  imports: [FmcDialog, FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fmc-dialog [visible]="true" header="Edit" (closed)="closed($event)">
      <button id="inner" type="button" fmcTip="Saves the card">Save</button>
    </fmc-dialog>
  `,
})
class DialogHost {
  closed: (trigger: string) => void = () => undefined;
}

@Component({
  imports: [FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span id="off-box" fmcTip="Nothing to send" fmcTipSilent>
      <button type="button" disabled>Send</button>
    </span>
    <button id="disabled" type="button" disabled fmcTip="Nothing to send">Send</button>
    <button id="soft" type="button" aria-disabled="true" fmcTip="No limit left">Next</button>
    <span id="text" fmcTip="The whole text"><i aria-hidden="true"></i>The whole…</span>
    <button id="on" type="button" fmcTip="Saves the card">Save</button>
    <a id="link" href="#" fmcTip="Opens the card">Card</a>
    <span id="on-box" fmcTip="Why"><button type="button">Go</button></span>
    <button type="button"><span id="inside" fmcTip="The whole text">The…</span></button>
    <button id="icon-off" type="button" disabled fmcTip="Nothing to delete"><i></i></button>
    <button id="icon-soft" type="button" aria-disabled="true" fmcTip="No page left"><i></i></button>
    <table>
      <tbody>
        <tr class="fmc-row-expandable">
          <td><span id="in-row" fmcTip="The whole text">The…</span></td>
          <td><span id="mark" data-fmc-no-toggle fmcTip="A note">!</span></td>
          <td class="fmc-table-actions">
            <button id="row-off" type="button" disabled fmcTip="Already sent"><i></i></button>
            <span id="row-box" fmcTip="Already sent" fmcTipSilent>
              <button type="button" disabled>Send</button>
            </span>
            <button id="row-soft" type="button" aria-disabled="true" fmcTip="No limit">Go</button>
            <button id="row-on" type="button" fmcTip="Sends it">Send</button>
          </td>
          <td class="fmc-table-select">
            <input id="row-check" type="checkbox" disabled fmcTip="Cannot be chosen" />
          </td>
        </tr>
      </tbody>
    </table>
  `,
})
class TouchHost {}

describe('[fmcTip]', () => {
  let fixture: ComponentFixture<Host>;
  let root: HTMLElement;
  const button = (id = 'save') => root.querySelector<HTMLButtonElement>(`#${id}`)!;
  const bubbles = () => [...document.querySelectorAll<HTMLElement>('.fmc-tip')];
  const bubble = () => bubbles()[0] ?? null;
  const pointer = (target: Element, type: string, pointerType = 'mouse') => {
    const event = new Event(type);
    Object.defineProperty(event, 'pointerType', { value: pointerType });
    target.dispatchEvent(event);
  };
  // jsdom has no notion of a focus that is «visible»: each test says which it is
  const focus = (target: Element, visible = true) => {
    const matches = target.matches.bind(target);
    vi.spyOn(target, 'matches').mockImplementation((selector: string) =>
      selector === ':focus-visible' ? visible : matches(selector),
    );
    target.dispatchEvent(new Event('focusin', { bubbles: true }));
  };
  const blur = (target: Element) => target.dispatchEvent(new Event('focusout', { bubbles: true }));
  const escape = () =>
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });

  beforeEach(() => {
    vi.useFakeTimers();
    fixture = TestBed.createComponent(Host);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    vi.useRealTimers();
    vi.restoreAllMocks();
    stubPopover();
  });

  it('creates no bubble until it is needed', () => {
    expect(bubbles()).toHaveLength(0);
  });

  it('opens after a short wait with the mouse, in a popover', () => {
    const show = vi.spyOn(HTMLElement.prototype, 'showPopover');
    pointer(button(), 'pointerenter');
    vi.advanceTimersByTime(FMC_TIP_OPEN_MS - 1);
    expect(bubble()).toBeNull();
    vi.advanceTimersByTime(1);
    expect(bubble().textContent).toBe('Saves the changes and closes the card');
    expect(bubble().getAttribute('role')).toBe('tooltip');
    expect(bubble().getAttribute('aria-hidden')).toBe('true');
    expect(bubble().getAttribute('popover')).toBe('manual');
    expect(bubble().parentElement).toBe(document.body);
    expect(bubble().getAttribute('data-fmc-side')).not.toBeNull();
    expect(show).toHaveBeenCalledTimes(1);
  });

  it('does not open if the pointer leaves before the wait is over', () => {
    pointer(button(), 'pointerenter');
    vi.advanceTimersByTime(FMC_TIP_OPEN_MS / 2);
    pointer(button(), 'pointerleave');
    vi.advanceTimersByTime(FMC_TIP_OPEN_MS);
    expect(bubble()).toBeNull();
  });

  it('opens at once with the focus of the keyboard and closes when it leaves', () => {
    focus(button());
    expect(bubble()).not.toBeNull();
    blur(button());
    expect(bubble()).toBeNull();
  });

  it('does not open with a focus that is not visible (mouse)', () => {
    focus(button(), false);
    vi.advanceTimersByTime(FMC_TIP_OPEN_MS);
    expect(bubble()).toBeNull();
  });

  it('opens with the focus where :focus-visible is not supported', () => {
    vi.spyOn(button(), 'matches').mockImplementation(() => {
      throw new DOMException('unknown selector', 'SyntaxError');
    });
    button().dispatchEvent(new Event('focusin', { bubbles: true }));
    expect(bubble()).not.toBeNull();
  });

  it('never opens with a touch', () => {
    pointer(button(), 'pointerenter', 'touch');
    pointer(button(), 'pointerdown', 'touch');
    focus(button());
    button().click();
    vi.advanceTimersByTime(FMC_TIP_OPEN_MS * 2);
    expect(bubble()).toBeNull();
    // The keyboard opens it again on the same button
    blur(button());
    focus(button());
    expect(bubble()).not.toBeNull();
  });

  describe('a touch where the tap does nothing else (U41)', () => {
    // A finger on what is touched: down and up bubble, enter and leave do not
    const finger = (target: Element, type: string) =>
      target.dispatchEvent(
        Object.assign(new Event(type, { bubbles: true }), { pointerType: 'touch' }),
      );
    // As a browser orders a tap: the finger leaves before the focus and the click
    const tap = (target: Element, click = true) => {
      pointer(target, 'pointerenter', 'touch');
      finger(target, 'pointerdown');
      finger(target, 'pointerup');
      pointer(target, 'pointerleave', 'touch');
      if (click) (target as HTMLElement).click();
      vi.advanceTimersByTime(FMC_TIP_CLOSE_MS * 2);
    };
    let touch: ComponentFixture<TouchHost>;
    let page: HTMLElement;
    const at = (selector: string) => page.querySelector<HTMLElement>(selector)!;

    beforeEach(() => {
      fixture.destroy();
      touch = TestBed.createComponent(TouchHost);
      page = touch.nativeElement as HTMLElement;
      document.body.appendChild(page);
      touch.detectChanges();
    });

    afterEach(() => {
      touch.destroy();
      page.remove();
    });

    it.each([
      ['a box around a button that is off', '#off-box'],
      ['a button off with aria-disabled', '#soft'],
      ['a text that is no control', '#text'],
      ['an icon inside it', '#text i'],
      ['a mark that keeps the row closed', '#mark'],
    ])('opens on %s', (_what, touched) => {
      tap(at(touched));
      expect(bubbles()).toHaveLength(1);
    });

    it('opens on a disabled button, which gets no click', () => {
      tap(at('#disabled'), false);
      expect(bubble().textContent).toBe('Nothing to send');
    });

    it('opens on the icon inside a button that is off, and closes with a second tap', () => {
      tap(at('#icon-off i'), false);
      expect(bubble().textContent).toBe('Nothing to delete');
      tap(at('#icon-off i'), false);
      expect(bubbles()).toHaveLength(0);
      // With aria-disabled the click arrives, and answers once
      tap(at('#icon-soft i'));
      expect(bubble().textContent).toBe('No page left');
    });

    it.each([
      ['a button that is off', '#row-off', false],
      ['the icon inside it', '#row-off i', false],
      ['a box around a button that is off', '#row-box', true],
      ['a button off with aria-disabled', '#row-soft', true],
      ['a box of the selection that is off', '#row-check', false],
    ])(
      'opens in the actions or selection cell of a row that opens on %s',
      (_what, touched, click) => {
        tap(at(touched), click);
        expect(bubbles()).toHaveLength(1);
      },
    );

    it('stays closed on a button that is on in the actions of a row', () => {
      tap(at('#row-on'));
      expect(bubbles()).toHaveLength(0);
    });

    it.each([
      ['a button that is on', '#on'],
      ['a link', '#link'],
      ['a box around a button that is on', '#on-box button'],
      ['a text inside a button', '#inside'],
      ['a text in a row that opens', '#in-row'],
    ])('stays closed on %s', (_what, touched) => {
      tap(at(touched));
      expect(bubbles()).toHaveLength(0);
    });

    it.each<[string, () => void]>([
      ['a second tap', () => tap(at('#text'))],
      ['a tap outside', () => pointer(document.body, 'pointerdown', 'touch')],
      ['a scroll', () => document.dispatchEvent(new Event('scroll'))],
      ['Esc', () => document.body.dispatchEvent(escape())],
    ])('closes with %s', (_what, close) => {
      tap(at('#text'));
      close();
      expect(bubbles()).toHaveLength(0);
    });

    it('stays while the bubble itself is touched, and leaves no listener behind', () => {
      const remove = vi.spyOn(document, 'removeEventListener');
      tap(at('#text'));
      tap(bubble(), false);
      expect(bubbles()).toHaveLength(1);
      touch.destroy();
      expect(bubbles()).toHaveLength(0);
      expect(remove.mock.calls.map((call) => call[0])).toEqual(
        expect.arrayContaining(['pointerdown', 'scroll', 'keydown']),
      );
    });
  });

  it('closes with a click, also before it has opened', () => {
    pointer(button(), 'pointerenter');
    pointer(button(), 'pointerdown');
    button().click();
    vi.advanceTimersByTime(FMC_TIP_OPEN_MS);
    expect(bubble()).toBeNull();
    focus(button());
    button().click();
    expect(bubble()).toBeNull();
  });

  it('stays open while the pointer is on the bubble and closes 150 ms after it leaves', () => {
    pointer(button(), 'pointerenter');
    vi.advanceTimersByTime(FMC_TIP_OPEN_MS);
    pointer(button(), 'pointerleave');
    vi.advanceTimersByTime(FMC_TIP_CLOSE_MS - 1);
    pointer(bubble(), 'pointerenter');
    vi.advanceTimersByTime(FMC_TIP_CLOSE_MS * 3);
    expect(bubble()).not.toBeNull();
    pointer(bubble(), 'pointerleave');
    vi.advanceTimersByTime(FMC_TIP_CLOSE_MS - 1);
    expect(bubble()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(bubble()).toBeNull();
    expect(FMC_TIP_CLOSE_MS).toBe(150);
    expect(FMC_TIP_OPEN_MS).toBe(400);
  });

  it('closes with Esc without stopping it nor preventing it', () => {
    focus(button());
    const seen = vi.fn();
    button().addEventListener('keydown', seen);
    const event = escape();
    button().dispatchEvent(event);
    expect(bubble()).toBeNull();
    expect(event.defaultPrevented).toBe(false);
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('leaves Esc to the dialog around it: one press closes both', () => {
    fixture.destroy();
    const dialog = TestBed.createComponent(DialogHost);
    const closed = vi.fn();
    dialog.componentInstance.closed = closed;
    dialog.detectChanges();
    const inner = (dialog.nativeElement as HTMLElement).querySelector<HTMLElement>('#inner')!;
    focus(inner);
    expect(bubble().parentElement!.tagName).toBe('DIALOG');
    inner.dispatchEvent(escape());
    expect(bubble()).toBeNull();
    expect(closed).toHaveBeenCalledExactlyOnceWith('escape');
    dialog.destroy();
  });

  it('keeps only one bubble open', () => {
    focus(button());
    focus(button('other'));
    expect(bubbles().map((b) => b.textContent)).toEqual(['Discards the changes']);
  });

  it('describes the button for screen readers, also with the bubble closed', () => {
    expect(button().getAttribute('aria-description')).toBe('Saves the changes and closes the card');
    // The same words as the name are not read twice, but are still shown
    expect(button('icon').getAttribute('aria-description')).toBeNull();
    focus(button('icon'));
    expect(bubble().textContent).toBe('Delete');
  });

  it('works on a button with aria-disabled', () => {
    focus(button('soft'));
    expect(bubble().textContent).toBe('Sends the quote');
  });

  it('does nothing without a text', () => {
    for (const empty of [null, undefined, '', '  ']) {
      fixture.componentInstance.text.set(empty);
      fixture.detectChanges();
      expect(button().hasAttribute('aria-description'), String(empty)).toBe(false);
      pointer(button(), 'pointerenter');
      vi.advanceTimersByTime(FMC_TIP_OPEN_MS);
      focus(button());
      expect(bubble(), String(empty)).toBeNull();
    }
  });

  it('follows a text that changes while the bubble is open', () => {
    focus(button());
    fixture.componentInstance.text.set('Saves without closing');
    fixture.detectChanges();
    expect(bubble().textContent).toBe('Saves without closing');
    expect(button().getAttribute('aria-description')).toBe('Saves without closing');
    fixture.componentInstance.text.set(null);
    fixture.detectChanges();
    expect(bubble()).toBeNull();
  });

  it('leaves no node and no listener when the button goes away', () => {
    const live = new Set<EventListenerOrEventListenerObject>();
    const add = document.addEventListener.bind(document);
    const remove = document.removeEventListener.bind(document);
    vi.spyOn(document, 'addEventListener').mockImplementation((type, listener, options) => {
      live.add(listener);
      add(type, listener, options);
    });
    vi.spyOn(document, 'removeEventListener').mockImplementation((type, listener, options) => {
      live.delete(listener);
      remove(type, listener, options);
    });
    focus(button('extra'));
    expect(live.size).toBeGreaterThan(0);
    fixture.componentInstance.extra.set(false);
    fixture.detectChanges();
    expect(bubbles()).toHaveLength(0);
    expect(live.size).toBe(0);
    // A wait in progress is dropped too
    pointer(button(), 'pointerenter');
    fixture.destroy();
    vi.advanceTimersByTime(FMC_TIP_OPEN_MS);
    expect(bubbles()).toHaveLength(0);
  });

  it('opens above its button, and below where the button asks for it', () => {
    // jsdom measures nothing: a button in the middle of the screen has room on both sides
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(100, 300, 80, 40),
    );
    focus(button());
    expect(bubble().getAttribute('data-fmc-side')).toBe('above');
    focus(button('other'));
    expect(bubble().getAttribute('data-fmc-side')).toBe('above');
    focus(button('under'));
    expect(bubble().getAttribute('data-fmc-side')).toBe('below');
  });

  it('is a fixed bubble where the Popover API is missing', () => {
    stubPopover()();
    focus(button());
    expect(bubble().hasAttribute('popover')).toBe(false);
    expect(bubble().style.top).not.toBe('');
    blur(button());
    expect(bubble()).toBeNull();
  });
});
