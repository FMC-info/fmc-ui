import { ChangeDetectionStrategy, Component, LOCALE_ID, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { FmcFormDialog } from '@fmc/ui/dialog';
import { FMC_FORM_TEXTS_EN as T } from '@fmc/ui/texts';
import { FmcDateField } from './date-field';
import { FMC_TODAY } from '@fmc/ui/texts';

// 1 March 2026 is a Sunday; «today» is Wednesday the 18th
const TODAY = '2026-03-18';

@Component({
  imports: [ReactiveFormsModule, FmcDateField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-date-field
      fieldId="day"
      name="day"
      label="Day"
      [min]="min()"
      [max]="max()"
      [required]="required()"
      [readonly]="readonly()"
      [placeholder]="placeholder()"
      [autocomplete]="autocomplete()"
      [formControl]="day"
    />
    <button type="button" id="elsewhere">Elsewhere</button>
  `,
})
class Host {
  readonly min = signal<string | null>(null);
  readonly max = signal<string | null>(null);
  readonly required = signal(false);
  readonly readonly = signal(false);
  readonly placeholder = signal<string | null>(null);
  readonly autocomplete = signal<string | null>(null);
  readonly day = new FormControl<string | null>(null);
}

@Component({
  imports: [ReactiveFormsModule, FmcFormDialog, FmcDateField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-form-dialog [visible]="true" header="Edit" (cancelled)="cancelled = cancelled + 1">
      <fmc-date-field fieldId="in-dialog" label="Due" [formControl]="day" />
    </fmc-form-dialog>
  `,
})
class DialogHost {
  readonly day = new FormControl<string | null>('2026-03-05');
  cancelled = 0;
}

describe('fmc-date-field with the calendar (U31)', () => {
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
  const input = () => q<HTMLInputElement>('#day');
  const button = () => q<HTMLButtonElement>('.fmc-date-button');
  const calendar = () => el.querySelector<HTMLElement>('[role="dialog"].fmc-calendar');
  const cell = (day: string) => q<HTMLTableCellElement>(`td[data-date="${day}"]`);
  const focused = () => document.activeElement?.getAttribute('data-date') ?? null;
  const title = () => q('.fmc-calendar-title').textContent!.trim();
  const error = () => el.querySelector('#day-error')?.textContent?.trim() ?? null;
  const nav = (label: string) =>
    q<HTMLButtonElement>(`.fmc-calendar button[aria-label="${label}"]`);
  const today = () => q<HTMLButtonElement>('.fmc-calendar-today');
  const clear = () => q<HTMLButtonElement>('.fmc-calendar-clear');

  const type = async (text: string) => {
    input().value = text;
    input().dispatchEvent(new Event('input'));
    await settle();
  };
  const leave = async () => {
    input().dispatchEvent(new Event('blur'));
    await settle();
  };
  const press = async (key: string, init: KeyboardEventInit = {}, target?: Element) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
    const element = target ?? document.activeElement!;
    element.dispatchEvent(event);
    // Space chooses on release, like a button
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
    host.day.setValue(value);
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

  describe('the text input', () => {
    it('is a numeric text field with the format as placeholder and a button to the calendar', async () => {
      await create();
      expect(input().type).toBe('text');
      expect(input().getAttribute('inputmode')).toBe('numeric');
      expect(input().getAttribute('autocomplete')).toBe('off');
      expect(input().classList).toContain('fmc-input');
      expect(input().getAttribute('placeholder')).toBe('dd/mm/yyyy');
      expect(button().type).toBe('button');
      expect(button().getAttribute('aria-haspopup')).toBe('dialog');
      expect(button().getAttribute('aria-expanded')).toBe('false');
      expect(button().querySelector('.bi-calendar3')?.getAttribute('aria-hidden')).toBe('true');
      expect(button().getAttribute('aria-label')).toBe('Choose date: Day');
      expect(calendar()).toBeNull();
    });

    it('takes a placeholder and an autocomplete of the page', async () => {
      await create(null, (h) => {
        h.placeholder.set('when');
        h.autocomplete.set('bday');
      });
      expect(input().getAttribute('placeholder')).toBe('when');
      expect(input().getAttribute('autocomplete')).toBe('bday');
    });

    it('shows an ISO value in the format of the language, and names the button with it', async () => {
      await create('2026-03-05');
      expect(input().value).toBe('05/03/2026');
      expect(button().getAttribute('aria-label')).toBe(
        'Change date: Day, giovedì 5 marzo 2026 selected',
      );
    });

    it('gives the ISO date only while the text is a date', async () => {
      await create();
      const seen: (string | null)[] = [];
      host.day.valueChanges.subscribe((value) => seen.push(value));
      await type('1');
      expect(host.day.value).toBeNull();
      expect(host.day.errors).toEqual({ incomplete: true });
      await type('1/2/20');
      expect(host.day.errors).toEqual({ shortYear: true });
      await type('31/02/2026');
      expect(host.day.errors).toEqual({ noSuchDate: true });
      await type('1/2/2026');
      expect(host.day.value).toBe('2026-02-01');
      expect(host.day.errors).toBeNull();
      // The text stays as written until the field is left
      expect(input().value).toBe('1/2/2026');
      await type('');
      expect(host.day.value).toBeNull();
      expect(host.day.errors).toBeNull();
    });

    it('explains each kind of wrong text once touched, with aria-invalid', async () => {
      await create();
      await type('12/');
      expect(error()).toBeNull();
      await leave();
      expect(host.day.touched).toBe(true);
      expect(error()).toBe(T.incompleteDate);
      expect(input().getAttribute('aria-invalid')).toBe('true');
      await type('12/03/26');
      expect(error()).toBe(T.shortYearDate);
      await type('30/02/2026');
      expect(error()).toBe(T.noSuchDate);
      await type('12/03/2026');
      expect(error()).toBeNull();
      expect(input().hasAttribute('aria-invalid')).toBe(false);
    });

    it('refuses a pasted time with a zone, instead of taking the day as written', async () => {
      await create('2026-03-01');
      await type('2026-03-05T23:30Z');
      expect(host.day.value).toBeNull();
      expect(host.day.errors).toEqual({ incomplete: true });
      await leave();
      expect(error()).toBe(T.incompleteDate);
      expect(input().value).toBe('2026-03-05T23:30Z');
    });

    it('says incomplete, not only required, about a half written required date', async () => {
      await create(null, (h) => h.day.addValidators(Validators.required));
      await type('12/');
      await leave();
      expect(error()).toBe(T.incompleteDate);
      await type('');
      expect(error()).toBe(T.required);
    });

    it('rewrites a good text on leaving and leaves a wrong one as it is', async () => {
      await create();
      await type('1.2.2026');
      await leave();
      expect(input().value).toBe('01/02/2026');
      await type('1.2.26');
      await leave();
      expect(input().value).toBe('1.2.26');
      await type('   ');
      await leave();
      expect(input().value).toBe('');
    });

    it('shows the date of a value with a time and keeps the value until the user touches it', async () => {
      await create('2026-03-05T10:30');
      expect(input().value).toBe('05/03/2026');
      await leave();
      await open();
      cell('2026-03-05').click();
      await settle();
      expect(host.day.value).toBe('2026-03-05T10:30');
      await type('6/3/2026');
      expect(host.day.value).toBe('2026-03-06');
    });

    it('is cleared by reset, also from a half written text', async () => {
      await create();
      await type('12/0');
      host.day.reset();
      await settle();
      expect(input().value).toBe('');
      expect(host.day.errors).toBeNull();
      host.day.setValue('2026-03-05');
      await settle();
      expect(input().value).toBe('05/03/2026');
    });

    it('checks min and max on a written date', async () => {
      await create(null, (h) => {
        h.min.set('2026-03-10');
        h.max.set('2026-03-20');
      });
      await type('9/3/2026');
      expect(host.day.errors).toEqual({ minDate: { min: '2026-03-10' } });
      await type('21/3/2026');
      expect(host.day.errors).toEqual({ maxDate: { max: '2026-03-20' } });
    });

    it('sends the ISO date with a native form, through a hidden input', async () => {
      await create('2026-03-05');
      expect(input().hasAttribute('name')).toBe(false);
      const hidden = () => q<HTMLInputElement>('input[type="hidden"][name="day"]');
      expect(hidden().value).toBe('2026-03-05');
      await type('6/3/2026');
      expect(hidden().value).toBe('2026-03-06');
      host.day.disable();
      await settle();
      expect(hidden().disabled).toBe(true);
    });

    it('has no active button when read-only or disabled', async () => {
      await create('2026-03-05', (h) => h.readonly.set(true));
      expect(input().readOnly).toBe(true);
      expect(el.querySelector('.fmc-date-button:not(:disabled)')).toBeNull();
      await press('ArrowDown', {}, input());
      expect(calendar()).toBeNull();
      host.readonly.set(false);
      await settle();
      expect(button().disabled).toBe(false);
      host.day.disable();
      await settle();
      expect(input().disabled).toBe(true);
      expect(el.querySelector('.fmc-date-button:not(:disabled)')).toBeNull();
    });
  });

  describe('the calendar', () => {
    it('is a named modal dialog with a grid of the month from Monday', async () => {
      await create('2026-03-05');
      await open();
      expect(calendar()!.getAttribute('aria-modal')).toBe('true');
      expect(calendar()!.getAttribute('aria-label')).toBe('Calendar: Day');
      expect(button().getAttribute('aria-expanded')).toBe('true');
      expect(title()).toBe('Marzo 2026');
      expect(q('.fmc-calendar-title').getAttribute('aria-live')).toBe('polite');
      const grid = q('table[role="grid"]');
      expect(grid.getAttribute('aria-labelledby')).toBe(q('.fmc-calendar-title').id);
      const headers = [...grid.querySelectorAll('th[scope="col"]')];
      expect(headers.map((th) => th.getAttribute('abbr'))).toEqual([
        'lunedì',
        'martedì',
        'mercoledì',
        'giovedì',
        'venerdì',
        'sabato',
        'domenica',
      ]);
      // Six rows in every month, so nothing jumps under the pointer; only days of this month
      expect(grid.querySelectorAll('tbody tr')).toHaveLength(6);
      expect(grid.querySelectorAll('td[data-date]')).toHaveLength(31);
      expect(cell('2026-03-05').getAttribute('aria-selected')).toBe('true');
      expect(grid.querySelectorAll('[aria-selected="true"]')).toHaveLength(1);
      expect(cell(TODAY).getAttribute('aria-current')).toBe('date');
      // One day only in the Tab order
      expect(grid.querySelectorAll('td[tabindex="0"]')).toHaveLength(1);
      expect(focused()).toBe('2026-03-05');
    });

    it('opens on today without a value, or on the nearest day inside the limits', async () => {
      await create();
      await open();
      expect(focused()).toBe(TODAY);
      await press('Escape');
      host.min.set('2026-05-10');
      await settle();
      await open();
      expect(focused()).toBe('2026-05-10');
      await press('Escape');
      host.min.set(null);
      host.max.set('2026-01-20');
      await settle();
      await open();
      expect(focused()).toBe('2026-01-20');
    });

    it('moves with arrows, Home and End, PageUp and PageDown, also by year', async () => {
      await create('2026-03-05');
      await open();
      const steps: [string, KeyboardEventInit, string][] = [
        ['ArrowRight', {}, '2026-03-06'],
        ['ArrowDown', {}, '2026-03-13'],
        ['ArrowLeft', {}, '2026-03-12'],
        ['ArrowUp', {}, '2026-03-05'],
        ['Home', {}, '2026-03-02'],
        ['End', {}, '2026-03-08'],
        ['PageDown', {}, '2026-04-08'],
        ['PageUp', {}, '2026-03-08'],
        ['PageDown', { shiftKey: true }, '2027-03-08'],
        ['PageUp', { shiftKey: true }, '2026-03-08'],
        ['ArrowUp', {}, '2026-03-01'],
        ['ArrowLeft', {}, '2026-02-28'],
      ];
      for (const [key, init, expected] of steps) {
        const event = await press(key, init);
        expect(focused(), key).toBe(expected);
        expect(event.defaultPrevented, key).toBe(true);
      }
      expect(title()).toBe('Febbraio 2026');
      expect(host.day.value).toBe('2026-03-05');
    });

    it('chooses with Enter, Space or a click, closes and gives the focus back to the button', async () => {
      await create('2026-03-05');
      for (const [key, expected, text] of [
        ['Enter', '2026-03-06', '06/03/2026'],
        [' ', '2026-03-07', '07/03/2026'],
      ]) {
        await open();
        await press('ArrowRight');
        await press(key);
        expect(calendar()).toBeNull();
        expect(host.day.value).toBe(expected);
        expect(input().value).toBe(text);
        expect(document.activeElement).toBe(button());
      }
      await open();
      cell('2026-03-20').click();
      await settle();
      expect(host.day.value).toBe('2026-03-20');
      expect(calendar()).toBeNull();
    });

    it('opens with ArrowDown or Alt+ArrowDown from the input and gives the focus back to it', async () => {
      await create('2026-03-05');
      for (const init of [{}, { altKey: true }]) {
        input().focus();
        const event = await press('ArrowDown', init);
        expect(event.defaultPrevented).toBe(true);
        expect(focused()).toBe('2026-03-05');
        await press('Escape');
        expect(calendar()).toBeNull();
        expect(document.activeElement).toBe(input());
      }
    });

    it('closes with Esc without choosing', async () => {
      await create('2026-03-05');
      await open();
      await press('ArrowRight');
      const event = await press('Escape');
      expect(event.defaultPrevented).toBe(true);
      expect(calendar()).toBeNull();
      expect(host.day.value).toBe('2026-03-05');
      expect(document.activeElement).toBe(button());
    });

    it('keeps Tab inside the panel', async () => {
      await create('2026-03-05');
      await open();
      clear().focus();
      let event = await press('Tab');
      expect(event.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(nav('Previous year'));
      event = await press('Tab', { shiftKey: true });
      expect(document.activeElement).toBe(clear());
      // In the middle the browser moves the focus by itself
      cell('2026-03-05').focus();
      event = await press('Tab');
      expect(event.defaultPrevented).toBe(false);
    });

    it('changes month and year with the buttons, which keep the focus', async () => {
      await create('2026-01-31');
      await open();
      nav('Next month').focus();
      nav('Next month').click();
      await settle();
      expect(title()).toBe('Febbraio 2026');
      expect(document.activeElement).toBe(nav('Next month'));
      expect(q('td[tabindex="0"]').getAttribute('data-date')).toBe('2026-02-28');
      nav('Next year').click();
      await settle();
      expect(title()).toBe('Febbraio 2027');
      nav('Previous year').click();
      nav('Previous month').click();
      await settle();
      expect(title()).toBe('Gennaio 2026');
    });

    it('turns off the days and the buttons outside the limits, and does not go there', async () => {
      await create('2026-03-12', (h) => {
        h.min.set('2026-03-10');
        h.max.set('2026-04-20');
      });
      await open();
      expect(cell('2026-03-09').getAttribute('aria-disabled')).toBe('true');
      expect(cell('2026-03-10').hasAttribute('aria-disabled')).toBe(false);
      cell('2026-03-09').click();
      await settle();
      expect(host.day.value).toBe('2026-03-12');
      expect(calendar()).not.toBeNull();
      for (const label of ['Previous year', 'Previous month']) {
        expect(nav(label).getAttribute('aria-disabled'), label).toBe('true');
      }
      nav('Previous month').click();
      await settle();
      expect(title()).toBe('Marzo 2026');
      await press('ArrowUp');
      expect(focused()).toBe('2026-03-10');
      await press('PageDown', { shiftKey: true });
      expect(focused()).toBe('2026-04-20');
      expect(nav('Next month').getAttribute('aria-disabled')).toBe('true');
    });

    it('chooses today, and turns it off when today is outside the limits', async () => {
      await create('2026-01-05');
      await open();
      expect(today().textContent!.trim()).toBe('Today');
      today().click();
      await settle();
      expect(host.day.value).toBe(TODAY);
      expect(input().value).toBe('18/03/2026');
      expect(calendar()).toBeNull();
      host.max.set('2026-03-01');
      await settle();
      await open();
      expect(today().disabled).toBe(true);
    });

    it('clears also a half written text; Clear is off only when there is nothing', async () => {
      await create();
      await open();
      expect(clear().textContent!.trim()).toBe('Clear');
      expect(clear().disabled).toBe(true);
      await press('Escape');
      await type('12/');
      await open();
      expect(clear().disabled).toBe(false);
      clear().click();
      await settle();
      expect(input().value).toBe('');
      expect(host.day.errors).toBeNull();
      expect(calendar()).toBeNull();
      await type('1/2/2026');
      await open();
      clear().click();
      await settle();
      expect(host.day.value).toBeNull();
    });

    it('closes with a press outside, and then the field is left', async () => {
      await create();
      await open();
      cell(TODAY).dispatchEvent(new Event('pointerdown', { bubbles: true }));
      await settle();
      expect(calendar()).not.toBeNull();
      document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      await settle();
      expect(calendar()).toBeNull();
      expect(host.day.touched).toBe(true);
    });

    it('closes when the button is pressed again', async () => {
      await create();
      await open();
      button().click();
      await settle();
      expect(calendar()).toBeNull();
    });

    it('does not mark the field touched while the focus is inside it', async () => {
      await create(null, (h) => {
        h.required.set(true);
        h.day.addValidators(Validators.required);
      });
      input().focus();
      button().focus();
      await settle();
      expect(host.day.touched).toBe(false);
      await open();
      expect(focused()).toBe(TODAY);
      await press('ArrowRight');
      await press('PageDown');
      nav('Next month').focus();
      await settle();
      expect(host.day.touched).toBe(false);
      expect(error()).toBeNull();
      await press('Escape');
      expect(host.day.touched).toBe(false);
      q<HTMLButtonElement>('#elsewhere').focus();
      await settle();
      expect(host.day.touched).toBe(true);
      expect(error()).toBe(T.required);
    });

    it('closes when the form disables the field', async () => {
      await create();
      await open();
      host.day.disable();
      await settle();
      expect(calendar()).toBeNull();
    });
  });

  it('keeps the window around it open on the first Esc', async () => {
    const dialog = TestBed.createComponent(DialogHost);
    fixture = dialog as unknown as ComponentFixture<Host>;
    el = dialog.nativeElement as HTMLElement;
    await settle();
    await open();
    expect(focused()).toBe('2026-03-05');
    const event = await press('Escape');
    expect(event.defaultPrevented).toBe(true);
    expect(calendar()).toBeNull();
    expect(dialog.componentInstance.cancelled).toBe(0);
    expect(document.activeElement).toBe(button());
    await press('Escape');
    expect(dialog.componentInstance.cancelled).toBe(1);
  });
});
