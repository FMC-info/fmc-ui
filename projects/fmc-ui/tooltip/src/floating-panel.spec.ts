import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FmcDialog } from '@fmc/ui/dialog';
import { stubPopover } from '@fmc/ui/testing';
import { FmcFloatingPanel } from './floating-panel';

@Component({
  imports: [FmcDialog, FmcFloatingPanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fmc-dialog [visible]="true" header="Edit">
      <div style="position: relative">
        <button #anchor type="button">Open</button>
        @if (open()) {
          <div fmcFloatingPanel class="panel" [anchor]="anchor" [align]="align()">
            <ul class="inner"></ul>
          </div>
        }
      </div>
    </fmc-dialog>
  `,
})
class Host {
  readonly open = signal(false);
  readonly align = signal<'start' | 'end'>('start');
}

/** Listeners added and not yet removed on a target, by type. */
function track(target: EventTarget): () => string[] {
  const live: [string, unknown][] = [];
  const add = target.addEventListener.bind(target);
  const remove = target.removeEventListener.bind(target);
  vi.spyOn(target, 'addEventListener').mockImplementation((type, listener, options) => {
    live.push([type, listener]);
    add(type, listener, options);
  });
  vi.spyOn(target, 'removeEventListener').mockImplementation((type, listener, options) => {
    const at = live.findIndex(([t, l]) => t === type && l === listener);
    if (at >= 0) live.splice(at, 1);
    remove(type, listener, options);
  });
  return () => live.map(([type]) => type);
}

const rect = (top: number, left: number, width: number, height: number) =>
  ({
    top,
    left,
    width,
    height,
    right: left + width,
    bottom: top + height,
  }) as DOMRect;

describe('[fmcFloatingPanel]', () => {
  let fixture: ComponentFixture<Host>;
  let root: HTMLElement;
  const panel = () => root.querySelector<HTMLElement>('.panel');
  const trigger = () =>
    [...root.querySelectorAll('button')].find((b) => b.textContent === 'Open') as HTMLElement;

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const openPanel = async () => {
    fixture.componentInstance.open.set(true);
    await settle();
  };

  beforeEach(async () => {
    vi.stubGlobal('innerWidth', 390);
    vi.stubGlobal('innerHeight', 844);
    fixture = TestBed.createComponent(Host);
    root = fixture.nativeElement as HTMLElement;
    await settle();
    vi.spyOn(trigger(), 'getBoundingClientRect').mockReturnValue(rect(100, 20, 200, 44));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    stubPopover();
  });

  it('opens in the top layer and stays a child of the dialog', async () => {
    const show = vi.spyOn(HTMLElement.prototype, 'showPopover');
    await openPanel();
    expect(panel()!.closest('dialog')).not.toBeNull();
    expect(panel()!.parentElement).toBe(trigger().parentElement);
    expect(panel()!.getAttribute('popover')).toBe('manual');
    expect(show).toHaveBeenCalledTimes(1);
    expect(show.mock.contexts[0]).toBe(panel());
    expect(panel()!.hasAttribute('data-popover-open')).toBe(true);
    expect(panel()!.classList).toContain('fmc-floating-panel');
  });

  it('takes its place from the rectangle of the anchor', async () => {
    await openPanel();
    const style = panel()!.style;
    expect([style.top, style.left, style.minWidth]).toEqual(['148px', '20px', '200px']);
    expect(style.getPropertyValue('--fmc-floating-max-height')).toBe('688px');
    expect(style.getPropertyValue('--fmc-floating-max-width')).toBe('374px');
    expect(panel()!.getAttribute('data-fmc-side')).toBe('below');
  });

  it('moves again with a scroll anywhere, a resize and a change of its inputs', async () => {
    await openPanel();
    const box = vi.mocked(trigger().getBoundingClientRect);
    box.mockReturnValue(rect(60, 20, 200, 44));
    trigger().parentElement!.dispatchEvent(new Event('scroll'));
    expect(panel()!.style.top).toBe('108px');
    box.mockReturnValue(rect(200, 20, 200, 44));
    window.dispatchEvent(new Event('resize'));
    expect(panel()!.style.top).toBe('248px');
    // A scroll inside the panel moves nothing
    box.mockReturnValue(rect(300, 20, 200, 44));
    panel()!.querySelector('.inner')!.dispatchEvent(new Event('scroll'));
    expect(panel()!.style.top).toBe('248px');
    vi.spyOn(panel()!, 'offsetWidth', 'get').mockReturnValue(300);
    fixture.componentInstance.align.set('end');
    await settle();
    expect(panel()!.style.left).toBe('8px');
  });

  it('follows the visual viewport, which the keyboard of a phone shrinks', async () => {
    const viewport = Object.assign(new EventTarget(), {
      offsetTop: 0,
      offsetLeft: 0,
      width: 390,
      height: 844,
    });
    vi.stubGlobal('visualViewport', viewport);
    const live = track(viewport);
    await openPanel();
    viewport.height = 400;
    viewport.dispatchEvent(new Event('resize'));
    expect(panel()!.style.getPropertyValue('--fmc-floating-max-height')).toBe('244px');
    fixture.componentInstance.open.set(false);
    await settle();
    expect(live()).toEqual([]);
  });

  it('moves again when its size changes, where ResizeObserver exists', async () => {
    let resized: () => void = () => undefined;
    const observed: Element[] = [];
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe(element: Element) {
          observed.push(element);
        }
        unobserve() {
          return undefined;
        }
        disconnect = disconnect;
      },
    );
    await openPanel();
    expect(observed).toContain(panel());
    expect(observed).toContain(trigger());
    vi.mocked(trigger().getBoundingClientRect).mockReturnValue(rect(700, 20, 200, 44));
    vi.spyOn(panel()!, 'offsetHeight', 'get').mockReturnValue(300);
    resized();
    // One frame later, so that the observer never changes what it is observing in the same pass
    await vi.waitFor(() => expect(panel()!.style.top).toBe('396px'));
    expect(panel()!.getAttribute('data-fmc-side')).toBe('above');
    fixture.componentInstance.open.set(false);
    await settle();
    expect(disconnect).toHaveBeenCalled();
  });

  it('leaves no listener behind and hides the popover when it is destroyed', async () => {
    const onDocument = track(document);
    const onWindow = track(window);
    const hide = vi.spyOn(HTMLElement.prototype, 'hidePopover');
    await openPanel();
    expect(onDocument()).toContain('scroll');
    expect(onWindow()).toContain('resize');
    fixture.componentInstance.open.set(false);
    await settle();
    expect(hide).toHaveBeenCalledTimes(1);
    expect(onDocument()).not.toContain('scroll');
    expect(onWindow()).not.toContain('resize');
    expect(panel()).toBeNull();
  });

  it('falls back to a plain absolute panel where the Popover API is missing', async () => {
    stubPopover()();
    expect('showPopover' in HTMLElement.prototype).toBe(false);
    await openPanel();
    expect(panel()!.hasAttribute('popover')).toBe(false);
    expect(panel()!.classList).toContain('fmc-floating-fallback');
    expect(panel()!.style.minWidth).toBe('100%');
    expect(panel()!.style.top).toBe('');
    fixture.componentInstance.open.set(false);
    await settle();
    expect(panel()).toBeNull();
  });
});
