/// <reference types="node" />
import { ChangeDetectionStrategy, Component, LOCALE_ID, signal } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeIt from '@angular/common/locales/it';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import {
  FmcPeriodMemory,
  type FmcPeriodChoice,
  type FmcPeriodValue,
  type FmcYearLimits,
} from '@fmc/ui/period-memory';
import { FMC_PERIOD_TEXTS_EN as T, FMC_TODAY } from '@fmc/ui/texts';
import { FMC_TIP_CLOSE_MS, FMC_TIP_OPEN_MS } from '@fmc/ui/tooltip';
import { readFileSync } from 'node:fs';
import { fmcStepPeriod } from './period-logic';
import { FMC_PERIOD_DEBOUNCE_MS, FmcPeriodPicker } from './period-picker';

registerLocaleData(localeIt);

const DECEMBER: FmcPeriodValue = { mode: 'month', year: 2026, month: 12 };

@Component({
  imports: [FmcPeriodPicker],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-period-picker
      [remember]="remember"
      [modes]="modes()"
      [years]="years()"
      [value]="value()"
      (periodChange)="told($event)"
    />
  `,
})
class Host {
  remember = true;
  readonly modes = signal<readonly FmcPeriodChoice[]>(['month', 'year', 'all']);
  readonly years = signal<FmcYearLimits | null>(null);
  readonly value = signal<FmcPeriodValue>(DECEMBER);
  readonly changes: FmcPeriodValue[] = [];

  told(period: FmcPeriodValue): void {
    this.changes.push(period);
    this.value.set(period);
  }
}

describe('fmc-period-picker', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;

  const settle = async () => {
    for (let round = 0; round < 3; round++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
  };
  const q = <E extends Element = HTMLButtonElement>(selector: string) =>
    el.querySelector<E>(selector);
  const current = () => q('.fmc-period-current')!;
  const shown = () => current()?.textContent?.trim() ?? null;
  const previous = () => q('.fmc-period-previous')!;
  const next = () => q('.fmc-period-next')!;
  const todayButton = () => q('.fmc-period-today')!;
  const mode = (label: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('fmc-segmented button')).find(
      (button) => button.textContent!.trim() === label,
    )!;
  const panel = () => q<HTMLElement>('.fmc-period-panel [role="dialog"]');
  const cell = (attribute: string, value: string) =>
    q<HTMLTableCellElement>(`td[data-${attribute}="${value}"]`)!;
  const focused = (attribute: string) => document.activeElement?.getAttribute(attribute) ?? null;
  const click = async (element: HTMLElement) => {
    element.click();
    await settle();
  };
  const press = async (key: string) => {
    const element = document.activeElement!;
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    element.dispatchEvent(event);
    await settle();
    return event;
  };
  const wait = async () => {
    await vi.advanceTimersByTimeAsync(FMC_PERIOD_DEBOUNCE_MS);
    await settle();
  };
  const memory = () => TestBed.inject(FmcPeriodMemory);

  async function open(setup: (host: Host) => void = () => undefined): Promise<void> {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    setup(host);
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    await settle();
  }

  beforeEach(() => {
    sessionStorage.clear();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    TestBed.configureTestingModule({
      providers: [
        { provide: LOCALE_ID, useValue: 'it' },
        { provide: FMC_TODAY, useValue: () => '2026-12-26' },
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    el?.remove();
  });

  it('shows the modes, the arrows, the month in the language of the page and «Today»', async () => {
    await open();
    const picker = el.querySelector('fmc-period-picker')!;
    expect(picker.getAttribute('role')).toBe('group');
    expect(picker.getAttribute('aria-label')).toBe(T.group);
    expect(mode(T.month).getAttribute('aria-pressed')).toBe('true');
    expect(shown()).toBe('dicembre 2026');
    expect(current().getAttribute('aria-label')).toBe('Choose the period: dicembre 2026');
    expect(previous().getAttribute('aria-label')).toBe(T.previousMonth);
    expect(next().getAttribute('aria-label')).toBe(T.nextMonth);
    expect(todayButton().textContent!.trim()).toBe(T.today);
    expect(el.querySelector('input[type="month"]')).toBeNull();
  });

  it('tells the period once, the last one, after five clicks on an arrow', async () => {
    await open();
    for (let i = 0; i < 5; i++) await click(next());
    expect(shown()).toBe('maggio 2027');
    expect(host.changes).toEqual([]);
    // Remembered at once, also by who leaves the page before the request
    expect(memory().remembered()).toEqual({ mode: 'month', year: 2027, month: 5 });
    await wait();
    expect(host.changes).toEqual([{ mode: 'month', year: 2027, month: 5 }]);
    await wait();
    expect(host.changes).toHaveLength(1);
  });

  it('tells nothing when the arrows come back where the page is', async () => {
    await open();
    await click(next());
    await click(previous());
    await wait();
    expect(host.changes).toEqual([]);
  });

  it('keeps a choice not yet told while the page passes again what it had', async () => {
    await open();
    await click(next());
    host.value.set({ ...DECEMBER });
    await settle();
    expect(shown()).toBe('gennaio 2027');
    await wait();
    expect(host.changes).toEqual([{ mode: 'month', year: 2027, month: 1 }]);
  });

  it('keeps a choice not yet told while the page reads it back from the memory', async () => {
    await open();
    await click(next());
    host.value.set(memory().period());
    await settle();
    await wait();
    expect(host.changes).toEqual([{ mode: 'month', year: 2027, month: 1 }]);
  });

  it('drops a choice not yet told when the page gives another period, or asks to', async () => {
    await open();
    await click(next());
    host.value.set({ mode: 'month', year: 2025, month: 4 });
    await settle();
    await wait();
    expect(shown()).toBe('aprile 2025');
    await click(next());
    const picker = fixture.debugElement.children[0].componentInstance as FmcPeriodPicker;
    picker.discardPending();
    await settle();
    await wait();
    expect(shown()).toBe('aprile 2025');
    expect(host.changes).toEqual([]);
  });

  it('keeps the year from month to year, and takes the month back', async () => {
    await open((h) => h.value.set({ mode: 'month', year: 2025, month: 3 }));
    await click(mode(T.year));
    expect(shown()).toBe('2025');
    // At once, with no wait
    expect(host.changes).toEqual([{ mode: 'year', year: 2025, month: 3 }]);
    expect(next().getAttribute('aria-label')).toBe(T.nextYear);
    await click(next());
    await click(mode(T.month));
    expect(shown()).toBe('marzo 2026');
    expect(host.changes.at(-1)).toEqual({ mode: 'month', year: 2026, month: 3 });
    await wait();
    expect(host.changes).toHaveLength(2);
  });

  it('goes back to the current month or year with «Today», keeping the mode', async () => {
    await open();
    await click(todayButton());
    expect(host.changes).toEqual([]);
    expect(memory().remembered()).toBeNull();
    host.value.set({ mode: 'year', year: 2024, month: 3 });
    await settle();
    await click(todayButton());
    expect(host.changes).toEqual([{ mode: 'year', year: 2026, month: 3 }]);
    host.value.set({ mode: 'month', year: 2024, month: 3 });
    await settle();
    await click(todayButton());
    expect(host.changes.at(-1)).toEqual({ mode: 'month', year: 2026, month: 12 });
  });

  it('stops the arrows at the limits, with the reason, and keeps the focus on them', async () => {
    await open((h) => {
      h.years.set({ min: 2026, max: 2026 });
      h.value.set({ mode: 'month', year: 2026, month: 11 });
    });
    expect(next().getAttribute('aria-disabled')).toBeNull();
    next().focus();
    await click(next());
    expect(next().getAttribute('aria-disabled')).toBe('true');
    expect(next().disabled).toBe(false);
    expect(document.activeElement).toBe(next());
    const id = next().getAttribute('aria-describedby')!;
    expect(el.querySelector(`#${id}`)!.textContent).toBe(T.lastReached);
    expect(next().getAttribute('aria-description')).toBe(T.lastReached);
    await click(next());
    expect(shown()).toBe('dicembre 2026');
    host.value.set({ mode: 'year', year: 2026, month: 1 });
    await settle();
    expect(previous().getAttribute('aria-disabled')).toBe('true');
    expect(previous().getAttribute('aria-description')).toBe(T.firstReached);
  });

  const bubble = () => document.querySelector<HTMLElement>('.fmc-tip');
  const hover = async (element: Element) => {
    element.dispatchEvent(
      Object.assign(new Event('pointerenter'), { pointerType: 'mouse' }) as Event,
    );
    await vi.advanceTimersByTimeAsync(FMC_TIP_OPEN_MS);
    await settle();
  };
  const leave = async (element: Element) => {
    element.dispatchEvent(new Event('pointerleave'));
    await vi.advanceTimersByTimeAsync(FMC_TIP_CLOSE_MS);
  };

  it('tells with the mouse why an arrow or «Today» is off, on the box around it', async () => {
    await open((h) => {
      h.years.set({ min: 2020, max: 2023 });
      h.value.set({ mode: 'year', year: 2023, month: 1 });
    });
    // DaisyUI takes the pointer from an `aria-disabled` button: the box is what the mouse reaches
    for (const [button, reason] of [
      [next(), T.lastReached],
      [todayButton(), T.todayUnavailable],
    ] as const) {
      const box = button.parentElement!;
      expect(box.classList).toContain('fmc-period-step');
      expect(box.classList).toContain('fmc-period-off');
      expect(box.hasAttribute('aria-description')).toBe(false);
      expect(button.getAttribute('aria-description')).toBe(reason);
      await hover(box);
      expect(bubble()!.textContent).toBe(reason);
      await leave(box);
    }
    expect(previous().parentElement!.classList).not.toContain('fmc-period-off');
    // With the button on, its box has nothing to say: the button has its own bubble
    await hover(previous().parentElement!);
    expect(bubble()).toBeNull();
  });

  it('tells with a touch why an arrow is off, never what an arrow that is on does', async () => {
    await open((h) => {
      h.years.set({ min: 2020, max: 2023 });
      h.value.set({ mode: 'year', year: 2023, month: 1 });
    });
    // As a finger does: DaisyUI takes the pointer from an off button, so the box is touched
    const tap = async (element: HTMLElement) => {
      element.dispatchEvent(
        Object.assign(new Event('pointerdown', { bubbles: true }), { pointerType: 'touch' }),
      );
      element.click();
      await settle();
    };
    await tap(next().parentElement!);
    expect(bubble()!.textContent).toBe(T.lastReached);
    await tap(previous());
    expect(bubble()).toBeNull();
  });

  it('keeps the focus where it is when the box of an arrow that is off is pressed', async () => {
    await open((h) => {
      h.years.set({ min: 2026, max: 2026 });
    });
    const press = (element: Element) => {
      const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
      element.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(press(next().parentElement!)).toBe(true);
    expect(press(previous().parentElement!)).toBe(false);
  });

  it('opens the bubbles below, so that they do not cover the modes', async () => {
    await open();
    for (const element of [previous(), current(), next(), todayButton()]) {
      await hover(element);
      expect(bubble()!.getAttribute('data-fmc-side')).toBe('below');
      await leave(element);
    }
  });

  it('drops an arrow not yet told when it is destroyed, with the choice remembered', async () => {
    await open();
    await click(next());
    fixture.destroy();
    await vi.advanceTimersByTimeAsync(FMC_PERIOD_DEBOUNCE_MS);
    expect(host.changes).toEqual([]);
    expect(memory().remembered()).toEqual({ mode: 'month', year: 2027, month: 1 });
  });

  it('keeps a year outside the limits shown and chosen, with arrows towards them only', async () => {
    await open((h) => {
      h.years.set({ min: 2024, max: 2028 });
      h.value.set({ mode: 'month', year: 2030, month: 3 });
    });
    expect(shown()).toBe('marzo 2030');
    expect(next().getAttribute('aria-disabled')).toBe('true');
    await click(current());
    expect(cell('month', '2030-03').getAttribute('aria-selected')).toBe('true');
    expect(cell('month', '2030-03').getAttribute('aria-disabled')).toBeNull();
    expect(cell('month', '2030-04').getAttribute('aria-disabled')).toBe('true');
    await click(current());
    await click(previous());
    expect(shown()).toBe('dicembre 2028');
    expect(next().getAttribute('aria-disabled')).toBe('true');
  });

  it('turns «Today» off, with the reason, when the current year cannot be chosen', async () => {
    await open((h) => {
      h.years.set({ min: 2020, max: 2023 });
      h.value.set({ mode: 'month', year: 2022, month: 1 });
    });
    expect(todayButton().getAttribute('aria-disabled')).toBe('true');
    expect(todayButton().getAttribute('aria-description')).toBe(T.todayUnavailable);
    await click(todayButton());
    expect(shown()).toBe('gennaio 2022');
    expect(host.changes).toEqual([]);
  });

  it('opens the months with the year on top, and takes one at once', async () => {
    await open();
    current().focus();
    await click(current());
    expect(current().getAttribute('aria-expanded')).toBe('true');
    expect(panel()!.getAttribute('aria-label')).toBe(T.monthPanel);
    expect(q<HTMLElement>('.fmc-calendar-title')!.textContent!.trim()).toBe('2026');
    expect(el.querySelector('.fmc-calendar-clear')).toBeNull();
    expect(q('.fmc-calendar-today')!.getAttribute('aria-description')).toBe(T.thisMonthTip);
    expect(focused('data-month')).toBe('2026-12');
    await press('ArrowLeft');
    expect(focused('data-month')).toBe('2026-11');
    await press('PageUp');
    expect(focused('data-month')).toBe('2025-11');
    await press('Enter');
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(current());
    expect(host.changes).toEqual([{ mode: 'month', year: 2025, month: 11 }]);
  });

  it('closes the panel with Esc, which stops there, and with a press outside', async () => {
    await open();
    await click(current());
    const event = await press('Escape');
    expect(event.defaultPrevented).toBe(true);
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(current());
    await click(current());
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await settle();
    expect(panel()).toBeNull();
    expect(host.changes).toEqual([]);
  });

  it('shows only years in the «year» mode, twelve a page', async () => {
    await open((h) => h.value.set({ mode: 'year', year: 2025, month: 3 }));
    await click(current());
    expect(panel()!.getAttribute('aria-label')).toBe(T.yearPanel);
    expect(el.querySelector('td[data-month]')).toBeNull();
    const years = () =>
      Array.from(el.querySelectorAll('td[data-year]'), (td) => td.getAttribute('data-year'));
    expect(years()).toHaveLength(12);
    expect(years()[0]).toBe('2017');
    expect(cell('year', '2025').getAttribute('aria-selected')).toBe('true');
    expect(cell('year', '2026').getAttribute('aria-current')).toBe('date');
    expect(focused('data-year')).toBe('2025');
    await click(q(`.fmc-years button[aria-label="${T.previousYears}"]`)!);
    expect(years().at(-1)).toBe('2016');
    await click(q(`.fmc-years button[aria-label="${T.nextYears}"]`)!);
    await click(cell('year', '2023'));
    expect(panel()).toBeNull();
    expect(host.changes).toEqual([{ mode: 'year', year: 2023, month: 3 }]);
  });

  it('moves in the years with the keyboard and keeps them inside the limits', async () => {
    await open((h) => {
      h.years.set({ min: 2024, max: 2028 });
      h.value.set({ mode: 'year', year: 2026, month: 3 });
    });
    await click(current());
    expect(cell('year', '2023').getAttribute('aria-disabled')).toBe('true');
    expect(cell('year', '2028').getAttribute('aria-disabled')).toBeNull();
    await press('ArrowRight');
    await press('ArrowDown');
    expect(focused('data-year')).toBe('2028');
    await press('PageUp');
    expect(focused('data-year')).toBe('2024');
    await click(cell('year', '2023'));
    expect(panel()).not.toBeNull();
    await press('Enter');
    expect(host.changes).toEqual([{ mode: 'year', year: 2024, month: 3 }]);
  });

  it('takes the years of a list, jumping the ones not in it', async () => {
    await open((h) => {
      h.years.set([2021, 2024, 2026]);
      h.value.set({ mode: 'year', year: 2026, month: 3 });
    });
    await click(previous());
    expect(shown()).toBe('2024');
    await click(current());
    expect(cell('year', '2025').getAttribute('aria-disabled')).toBe('true');
  });

  it('has no buttons of the mode with months only, and shows the month of a remembered year', async () => {
    await open((h) => {
      h.modes.set(['month']);
      memory().set({ mode: 'year', year: 2025, month: 4 });
      h.value.set(memory().period());
    });
    expect(el.querySelector('fmc-segmented')).toBeNull();
    expect(shown()).toBe('aprile 2025');
    await click(next());
    // Year and month change, the remembered mode stays
    expect(memory().remembered()).toEqual({ mode: 'year', year: 2025, month: 5 });
    await wait();
    expect(host.changes).toEqual([{ mode: 'month', year: 2025, month: 5 }]);
  });

  it('has no period to move with «All», which is not remembered', async () => {
    await open();
    await click(mode(T.all));
    expect(el.querySelector('.fmc-period-move')).toBeNull();
    expect(host.changes).toEqual([{ mode: 'all', year: 2026, month: 12 }]);
    expect(memory().remembered()).toBeNull();
    expect(sessionStorage.length).toBe(0);
    await click(mode(T.month));
    expect(shown()).toBe('dicembre 2026');
  });

  it('writes nothing in the memory without `remember`', async () => {
    await open((h) => (h.remember = false));
    await click(next());
    await wait();
    expect(sessionStorage.length).toBe(0);
  });
});

describe('fmcStepPeriod', () => {
  const month = (year: number, m: number): FmcPeriodValue => ({ mode: 'month', year, month: m });

  it('crosses the years', () => {
    expect(fmcStepPeriod(month(2026, 12), 1, null)).toEqual(month(2027, 1));
    expect(fmcStepPeriod(month(2026, 1), -1, null)).toEqual(month(2025, 12));
  });

  it('jumps the years not in a list, and stops at its ends', () => {
    expect(fmcStepPeriod(month(2023, 12), 1, [2023, 2025])).toEqual(month(2025, 1));
    expect(fmcStepPeriod(month(2025, 1), -1, [2023, 2025])).toEqual(month(2023, 12));
    expect(fmcStepPeriod(month(2023, 1), -1, [2023, 2025])).toBeNull();
    expect(fmcStepPeriod(month(2025, 12), 1, [2023, 2025])).toBeNull();
  });

  it('has no step with «all»', () => {
    expect(fmcStepPeriod({ mode: 'all', year: 2026, month: 1 }, 1, null)).toBeNull();
  });
});

describe('period.css', () => {
  const css = readFileSync('projects/fmc-ui/styles/period.css', 'utf8').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  );

  it('wraps on a narrow screen, with no horizontal scroll, and 44 px on touch', () => {
    expect(css).toMatch(/\.fmc-period\)\s*\{[^}]*flex-wrap: wrap/);
    expect(css).not.toContain('overflow');
    expect(css).not.toContain('nowrap');
    const value = 'var\\(--fmc-period-size, var\\(--fmc-period-default, 2\\.5rem\\)\\)';
    expect(css).toMatch(
      new RegExp(`pointer: coarse[\\s\\S]*--size: max\\(2\\.75rem, ${value}\\);`),
    );
  });

  it('makes every button 40 px with a mouse, and a site can give another height', () => {
    const value = 'var\\(--fmc-period-size, var\\(--fmc-period-default, 2\\.5rem\\)\\)';
    expect(css).toMatch(new RegExp(`:where\\(\\.fmc-period \\.btn\\)\\s*\\{\\s*--size: ${value};`));
    // The sheet sets no default of its own for a place: 44 px come from the touch rule alone
    expect(css).not.toMatch(/--fmc-period-default:/);
  });

  it('has 44 px cells and buttons in the grids of months and years, with every pointer', () => {
    const form = readFileSync('projects/fmc-ui/styles/form.css', 'utf8');
    const body = (selector: string) =>
      form.slice(form.indexOf(`${selector} {`)).match(/\{([^}]*)\}/)![1];
    expect(body(':where(.fmc-calendar-grid td)')).toContain('height: 2.75rem');
    expect(body(':where(.fmc-calendar-grid.fmc-months-grid td)')).toContain('height: 3rem');
    expect(body(':where(.fmc-calendar-nav)')).toContain('height: 2.75rem');
    expect(body(':where(.fmc-calendar-action)')).toContain('min-height: 2.75rem');
  });
});
