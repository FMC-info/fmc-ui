import { ChangeDetectionStrategy, Component, LOCALE_ID, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { FmcFormDialog } from '@fmc/ui/dialog';
import { FMC_FORM_TEXTS_EN as T } from '@fmc/ui/texts';
import { FmcDateField } from './date-field';
import type { FmcYearSpan } from './date-parts';
import { FMC_TODAY } from '@fmc/ui/texts';

const TODAY = '2026-03-18';

@Component({
  imports: [ReactiveFormsModule, FmcDateField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-date-field
      fieldId="ym"
      name="start"
      label="Start"
      mode="year-month"
      [min]="min()"
      [max]="max()"
      [years]="years()"
      [required]="required()"
      [formControl]="ym"
    />
  `,
})
class Host {
  readonly min = signal<string | number | null>(null);
  readonly max = signal<string | number | null>(null);
  readonly years = signal<FmcYearSpan | null>(null);
  readonly required = signal(false);
  readonly ym = new FormControl<string | null>(null);
}

@Component({
  imports: [ReactiveFormsModule, FmcFormDialog, FmcDateField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-form-dialog [visible]="true" header="Edit" (cancelled)="cancelled = cancelled + 1">
      <fmc-date-field fieldId="ym" label="Start" mode="year-month" [formControl]="ym" />
    </fmc-form-dialog>
  `,
})
class DialogHost {
  readonly ym = new FormControl<string | null>('2026-03');
  cancelled = 0;
}

describe('fmc-date-field in year-month: one field (U35)', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;

  const settle = async () => {
    for (let round = 0; round < 3; round++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
  };
  const q = <E extends Element = HTMLElement>(selector: string) => el.querySelector<E>(selector)!;
  const input = () => q<HTMLInputElement>('#ym');
  const button = () => q<HTMLButtonElement>('.fmc-date-button');
  const panel = () => el.querySelector<HTMLElement>('[role="dialog"].fmc-months');
  const cell = (month: string) => q<HTMLTableCellElement>(`td[data-month="${month}"]`);
  const focused = () => document.activeElement?.getAttribute('data-month') ?? null;
  const title = () => q('.fmc-calendar-title').textContent!.trim();
  const error = () => el.querySelector('#ym-error')?.textContent?.trim() ?? null;
  const nav = (label: string) => q<HTMLButtonElement>(`.fmc-months button[aria-label="${label}"]`);

  const type = async (text: string) => {
    input().value = text;
    input().dispatchEvent(new Event('input'));
    await settle();
  };
  const leave = async () => {
    input().dispatchEvent(new Event('change'));
    input().dispatchEvent(new Event('blur'));
    await settle();
  };
  const press = async (key: string) => {
    const element = document.activeElement!;
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    element.dispatchEvent(event);
    if (key === ' ') {
      element.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true, cancelable: true }));
    }
    await settle();
    return event;
  };
  const open = async () => {
    button().click();
    await settle();
  };
  const create = async (value: string | null = null, init?: (h: Host) => void) => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    host.ym.setValue(value);
    init?.(host);
    await settle();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: LOCALE_ID, useValue: 'it' },
        { provide: FMC_TODAY, useValue: () => TODAY },
      ],
    });
  });

  it('is one text field mm/yyyy with one button, and no select', async () => {
    await create('2026-03');
    expect(el.querySelectorAll('select')).toHaveLength(0);
    expect(el.querySelectorAll('label')).toHaveLength(1);
    expect(input().type).toBe('text');
    expect(input().getAttribute('inputmode')).toBe('numeric');
    expect(input().getAttribute('placeholder')).toBe('mm/yyyy');
    expect(input().value).toBe('03/2026');
    expect(button().getAttribute('aria-label')).toBe('Change month: Start, Marzo 2026 selected');
    expect(q<HTMLInputElement>('input[type="hidden"][name="start"]').value).toBe('2026-03');
  });

  it('refuses a pasted time with a zone, instead of taking the month as written', async () => {
    await create('2026-03');
    await type('2026-03-31T23:30:00+00:00');
    expect(host.ym.value).toBeNull();
    expect(host.ym.errors).toEqual({ incomplete: true });
    await leave();
    expect(error()).toBe(T.incompleteDate);
    expect(input().value).toBe('2026-03-31T23:30:00+00:00');
  });

  it('keeps a saved value five years old, written and valid until it is touched', async () => {
    await create('2021-03');
    host.ym.markAsTouched();
    await settle();
    expect(input().value).toBe('03/2021');
    expect(host.ym.errors).toBeNull();
    expect(error()).toBeNull();
    await leave();
    expect(host.ym.value).toBe('2021-03');
    expect(host.ym.errors).toBeNull();
    // The arrows of the panel go as far as it, and it stays the only month to take there
    await open();
    expect(title()).toBe('2021');
    expect(cell('2021-03').getAttribute('aria-selected')).toBe('true');
    expect(cell('2021-03').hasAttribute('aria-disabled')).toBe(false);
    expect(cell('2021-04').getAttribute('aria-disabled')).toBe('true');
    expect(nav('Previous year').getAttribute('aria-disabled')).toBe('true');
    expect(nav('Next year').hasAttribute('aria-disabled')).toBe(false);
  });

  it('takes from two years before today to two after, or the years given', async () => {
    await create();
    await type('1/2024');
    expect(host.ym.errors).toBeNull();
    await type('12/2028');
    expect(host.ym.value).toBe('2028-12');
    expect(host.ym.errors).toBeNull();
    await type('12/2023');
    expect(host.ym.errors).toEqual({ minDate: { min: '2024-01' } });
    await leave();
    expect(error()).toBe('Enter a date from 01/2024 onwards.');
    await type('1/2029');
    expect(host.ym.errors).toEqual({ maxDate: { max: '2028-12' } });
    expect(error()).toBe('Enter a date up to 12/2028.');

    host.years.set({ before: 0, after: 5 });
    await settle();
    await type('1/2031');
    expect(host.ym.errors).toBeNull();
    await type('12/2025');
    expect(host.ym.errors).toEqual({ minDate: { min: '2026-01' } });
  });

  it('checks again when min, max or the years change', async () => {
    await create();
    await type('6/2025');
    expect(host.ym.errors).toBeNull();
    host.years.set({ before: 0, after: 1 });
    await settle();
    expect(host.ym.errors).toEqual({ minDate: { min: '2026-01' } });
    host.years.set(null);
    await settle();
    expect(host.ym.errors).toBeNull();
    host.max.set('2025-05-31');
    await settle();
    expect(host.ym.errors).toEqual({ maxDate: { max: '2025-05' } });
    host.max.set(null);
    host.min.set('2025-07-01');
    await settle();
    expect(host.ym.errors).toEqual({ minDate: { min: '2025-07' } });
  });

  it('lets min and max win over the years', async () => {
    await create(null, (h) => {
      h.min.set('2015-06-10');
      h.max.set(2030);
    });
    await type('6/2015');
    expect(host.ym.errors).toBeNull();
    await type('5/2015');
    expect(host.ym.errors).toEqual({ minDate: { min: '2015-06' } });
    await type('12/2030');
    expect(host.ym.errors).toBeNull();
    await type('1/2031');
    expect(host.ym.errors).toEqual({ maxDate: { max: '2030-12' } });
  });

  it('reads what a person writes and refuses a year of two digits', async () => {
    await create();
    for (const text of ['3/2026', '032026', '2026-03', '3.2026', '3 2026', '2026-03-15']) {
      await type('');
      await type(text);
      expect(host.ym.value, text).toBe('2026-03');
    }
    await leave();
    expect(input().value).toBe('03/2026');
    for (const [text, errors] of [
      ['3/26', { shortYear: true }],
      ['0326', { shortYear: true }],
      ['13/2026', { noSuchDate: true }],
      ['3/', { incomplete: true }],
      ['marzo', { incomplete: true }],
    ] as const) {
      await type(text);
      expect(host.ym.value, text).toBeNull();
      expect(host.ym.errors, text).toEqual(errors);
    }
    expect(error()).toBe(T.incompleteDate);
    await type('3/26');
    expect(error()).toBe(T.shortYearDate);
    await type('');
    expect(host.ym.errors).toBeNull();
  });

  it('says one message for an empty required field', async () => {
    await create(null, (h) => {
      h.required.set(true);
      h.ym.addValidators(Validators.required);
    });
    await leave();
    expect(el.querySelectorAll('.fmc-field-error')).toHaveLength(1);
    expect(error()).toBe(T.required);
  });

  it('is cleared by reset, also from a half written text', async () => {
    await create();
    await type('3/');
    host.ym.reset();
    await settle();
    expect(input().value).toBe('');
    expect(host.ym.errors).toBeNull();
  });

  describe('the panel of the months', () => {
    it('is a named modal dialog with the twelve months of a year', async () => {
      await create('2026-05');
      await open();
      expect(panel()!.getAttribute('aria-modal')).toBe('true');
      expect(panel()!.getAttribute('aria-label')).toBe('Calendar: Start');
      expect(title()).toBe('2026');
      expect(q('.fmc-calendar-title').getAttribute('aria-live')).toBe('polite');
      const grid = q('table[role="grid"]');
      expect(grid.getAttribute('aria-labelledby')).toBe(q('.fmc-calendar-title').id);
      expect(grid.querySelectorAll('tr')).toHaveLength(4);
      expect(grid.querySelectorAll('td[data-month]')).toHaveLength(12);
      const march = cell('2026-03');
      expect(march.querySelector('[aria-hidden="true"]')!.textContent).toBe('Mar');
      expect(march.querySelector('.fmc-calendar-sr')!.textContent).toBe('Marzo');
      expect(march.getAttribute('aria-current')).toBe('date');
      expect(cell('2026-05').getAttribute('aria-selected')).toBe('true');
      expect(grid.querySelectorAll('td[tabindex="0"]')).toHaveLength(1);
      expect(focused()).toBe('2026-05');
    });

    it('moves with arrows, Home and End of the row, PageUp and PageDown by year', async () => {
      await create('2026-03');
      await open();
      const steps: [string, string][] = [
        ['ArrowRight', '2026-04'],
        ['ArrowDown', '2026-07'],
        ['ArrowLeft', '2026-06'],
        ['ArrowUp', '2026-03'],
        ['Home', '2026-01'],
        ['End', '2026-03'],
        ['ArrowDown', '2026-06'],
        ['PageDown', '2027-06'],
        ['PageUp', '2026-06'],
        ['PageUp', '2025-06'],
        ['PageUp', '2024-06'],
        // The first month of the range: the keyboard does not go past it
        ['PageUp', '2024-01'],
        ['ArrowLeft', '2024-01'],
      ];
      for (const [key, expected] of steps) {
        const event = await press(key);
        expect(focused(), key).toBe(expected);
        expect(event.defaultPrevented, key).toBe(true);
      }
      expect(title()).toBe('2024');
      expect(host.ym.value).toBe('2026-03');
    });

    it('changes year with the arrows, which keep the focus and stop at the range', async () => {
      await create('2026-03');
      await open();
      nav('Next year').focus();
      nav('Next year').click();
      nav('Next year').click();
      await settle();
      expect(title()).toBe('2028');
      expect(document.activeElement).toBe(nav('Next year'));
      expect(nav('Next year').getAttribute('aria-disabled')).toBe('true');
      nav('Next year').click();
      await settle();
      expect(title()).toBe('2028');
    });

    it('chooses with Enter, Space or a click and gives the focus back to the button', async () => {
      await create('2026-03');
      for (const [key, expected, text] of [
        ['Enter', '2026-04', '04/2026'],
        [' ', '2026-05', '05/2026'],
      ]) {
        await open();
        await press('ArrowRight');
        await press(key);
        expect(panel()).toBeNull();
        expect(host.ym.value).toBe(expected);
        expect(input().value).toBe(text);
        expect(document.activeElement).toBe(button());
      }
      await open();
      cell('2026-11').click();
      await settle();
      expect(host.ym.value).toBe('2026-11');
      expect(panel()).toBeNull();
    });

    it('has «This month» and «Clear»', async () => {
      await create('2025-01');
      await open();
      const now = q<HTMLButtonElement>('.fmc-calendar-today');
      expect(now.textContent!.trim()).toBe('This month');
      now.click();
      await settle();
      expect(host.ym.value).toBe('2026-03');
      await open();
      q<HTMLButtonElement>('.fmc-calendar-clear').click();
      await settle();
      expect(host.ym.value).toBeNull();
      expect(input().value).toBe('');
    });

    it('opens with ArrowDown from the input, closes with Esc without choosing', async () => {
      await create('2026-03');
      input().focus();
      await press('ArrowDown');
      expect(focused()).toBe('2026-03');
      await press('ArrowRight');
      const event = await press('Escape');
      expect(event.defaultPrevented).toBe(true);
      expect(panel()).toBeNull();
      expect(host.ym.value).toBe('2026-03');
      expect(document.activeElement).toBe(input());
    });

    it('keeps the window around it open on the first Esc', async () => {
      const dialog = TestBed.createComponent(DialogHost);
      fixture = dialog as unknown as ComponentFixture<Host>;
      el = dialog.nativeElement as HTMLElement;
      await settle();
      await open();
      await press('Escape');
      expect(panel()).toBeNull();
      expect(dialog.componentInstance.cancelled).toBe(0);
      await press('Escape');
      expect(dialog.componentInstance.cancelled).toBe(1);
    });
  });
});
