import { ChangeDetectionStrategy, Component, LOCALE_ID, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { FmcFormDialog } from '@fmc/ui/dialog';
import { FMC_FORM_TEXTS_EN as T } from '@fmc/ui/texts';
import { FmcDateField } from './date-field';
import { FMC_TODAY } from '@fmc/ui/texts';

const TODAY = '2026-03-18';

@Component({
  imports: [ReactiveFormsModule, FmcDateField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-date-field
      fieldId="at"
      name="at"
      label="At"
      withTime
      [min]="min()"
      [max]="max()"
      [formControl]="at"
    />
  `,
})
class Host {
  readonly min = signal<string | null>(null);
  readonly max = signal<string | null>(null);
  readonly at = new FormControl<string | null>(null);
}

@Component({
  imports: [ReactiveFormsModule, FmcFormDialog, FmcDateField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-form-dialog [visible]="true" header="Edit" (cancelled)="cancelled = cancelled + 1">
      <fmc-date-field fieldId="at" label="At" withTime [formControl]="at" />
    </fmc-form-dialog>
  `,
})
class DialogHost {
  readonly at = new FormControl<string | null>('2026-03-05T09:30');
  cancelled = 0;
}

describe('fmc-date-field with the time (U31)', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;
  let seen: (string | null)[];

  const settle = async () => {
    for (let round = 0; round < 3; round++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
  };
  const q = <E extends Element = HTMLElement>(selector: string) => el.querySelector<E>(selector)!;
  const input = () => q<HTMLInputElement>('#at');
  const button = () => q<HTMLButtonElement>('.fmc-date-button');
  const calendar = () => el.querySelector<HTMLElement>('[role="dialog"].fmc-calendar');
  const cell = (day: string) => q<HTMLTableCellElement>(`td[data-date="${day}"]`);
  const hours = () => q<HTMLInputElement>('.fmc-time-hours');
  const minutes = () => q<HTMLInputElement>('.fmc-time-minutes');
  const done = () => q<HTMLButtonElement>('.fmc-calendar-done');
  const error = () => el.querySelector('#at-error')?.textContent?.trim() ?? null;
  const byLabel = (label: string) =>
    q<HTMLButtonElement>(`.fmc-calendar button[aria-label="${label}"]`);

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
  const spin = async (field: HTMLInputElement, text: string) => {
    field.value = text;
    field.dispatchEvent(new Event('input'));
    await settle();
  };
  const press = async (key: string, target: Element = document.activeElement!) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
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
    host.at.setValue(value);
    init?.(host);
    seen = [];
    host.at.valueChanges.subscribe((v) => seen.push(v));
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

  it('is one text field «dd/mm/yyyy hh:mm», 24 hours', async () => {
    await create('2026-03-05T14:30');
    expect(input().type).toBe('text');
    expect(input().getAttribute('placeholder')).toBe('dd/mm/yyyy hh:mm');
    expect(input().value).toBe('05/03/2026 14:30');
    expect(q<HTMLInputElement>('input[type="hidden"][name="at"]').value).toBe('2026-03-05T14:30');
    await leave();
    expect(host.at.value).toBe('2026-03-05T14:30');
  });

  it('reads one or two digits of the hour, «:» or «.», twelve digits and a pasted ISO', async () => {
    await create();
    for (const [text, value] of [
      ['5/3/2026 9:05', '2026-03-05T09:05'],
      ['05/03/2026 14.05', '2026-03-05T14:05'],
      ['050320261405', '2026-03-05T14:05'],
      ['2026-03-05T14:05:59', '2026-03-05T14:05'],
      ['2026-03-05 14:05:59.123', '2026-03-05T14:05'],
      ['5 3 2026 00:00', '2026-03-05T00:00'],
    ]) {
      await type(text);
      expect(host.at.value, text).toBe(value);
      expect(host.at.errors, text).toBeNull();
    }
    await leave();
    expect(input().value).toBe('05/03/2026 00:00');
  });

  it('never invents the time: a day alone is incomplete, never midnight', async () => {
    await create();
    for (const text of ['5/3/2026', '05032026', '5/3/2026 14', '5/3/2026 9:5', '2026-03-05']) {
      await type(text);
      expect(host.at.value, text).toBeNull();
      expect(host.at.errors, text).toEqual({ incomplete: true });
    }
    await leave();
    expect(error()).toBe(T.missingTime);
    await type('5/3/2026 25:00');
    expect(host.at.errors).toEqual({ noSuchTime: true });
    expect(error()).toBe(T.noSuchTime);
    await type('5/3/2026 10:60');
    expect(host.at.errors).toEqual({ noSuchTime: true });
    await type('31/02/2026 10:00');
    expect(error()).toBe(T.noSuchDate);
    await type('5/3');
    expect(error()).toBe(T.incompleteDate);
    expect(seen.filter((v) => v !== null)).toEqual([]);
  });

  it('refuses a pasted time with a zone: it is never read as the local hour', async () => {
    for (const text of [
      '2026-03-05T14:05Z',
      '2026-03-05T14:05:59.123456+02:00',
      '2026-03-05 14:05 -0500',
      '2026-03-05T14:05+01',
      '2026-03-05t14:05z',
    ]) {
      await create('2026-03-01T08:00');
      await type(text);
      expect(host.at.value, text).toBeNull();
      expect(host.at.errors, text).toEqual({ incomplete: true });
      await leave();
      expect(error(), text).toBe(T.incompleteDate);
      // What was pasted stays, to be corrected
      expect(input().value, text).toBe(text);
      fixture.destroy();
    }
  });

  it('keeps the panel open on the day, goes to the hours and waits for them', async () => {
    await create();
    await open();
    cell('2026-03-20').click();
    await settle();
    expect(calendar()).not.toBeNull();
    expect(document.activeElement).toBe(hours());
    expect(input().value).toBe('20/03/2026');
    expect(host.at.value).toBeNull();
    expect(host.at.errors).toEqual({ incomplete: true });
    expect(cell('2026-03-20').getAttribute('aria-selected')).toBe('true');
    await spin(hours(), '14');
    expect(host.at.value).toBe('2026-03-20T14:00');
    expect(minutes().value).toBe('00');
    expect(input().value).toBe('20/03/2026 14:00');
    expect(seen.filter((v) => v !== null)).toEqual(['2026-03-20T14:00']);
  });

  it('keeps the time when the day changes, also with Today', async () => {
    await create('2026-03-05T14:30');
    await open();
    expect(hours().value).toBe('14');
    expect(minutes().value).toBe('30');
    cell('2026-03-09').click();
    await settle();
    expect(host.at.value).toBe('2026-03-09T14:30');
    q<HTMLButtonElement>('.fmc-calendar-today').click();
    await settle();
    expect(host.at.value).toBe(`${TODAY}T14:30`);
    expect(calendar()).not.toBeNull();
  });

  it('keeps a time given before the day, and minutes given before the hour', async () => {
    await create();
    await open();
    await spin(minutes(), '45');
    await spin(hours(), '8');
    expect(host.at.value).toBeNull();
    expect(input().value).toBe('');
    cell('2026-03-20').click();
    await settle();
    expect(host.at.value).toBe('2026-03-20T08:45');
  });

  it('has two spinbuttons, typed or moved by keys and by their buttons', async () => {
    await create('2026-03-05T23:00');
    await open();
    for (const [field, max, now] of [
      [hours(), '23', '23'],
      [minutes(), '59', '0'],
    ] as const) {
      expect(field.getAttribute('role')).toBe('spinbutton');
      expect(field.getAttribute('inputmode')).toBe('numeric');
      expect(field.getAttribute('aria-valuemin')).toBe('0');
      expect(field.getAttribute('aria-valuemax')).toBe(max);
      expect(field.getAttribute('aria-valuenow')).toBe(now);
    }
    expect(el.querySelector(`label[for="${hours().id}"]`)!.textContent!.trim()).toBe('Hours');
    expect(el.querySelector(`label[for="${minutes().id}"]`)!.textContent!.trim()).toBe('Minutes');
    for (const label of ['Increase hours', 'Decrease hours', 'Increase minutes']) {
      expect(byLabel(label).getAttribute('tabindex'), label).toBe('-1');
      expect(byLabel(label).type, label).toBe('button');
    }

    // Any minute can be written; the steps go by five
    await spin(minutes(), '07');
    expect(host.at.value).toBe('2026-03-05T23:07');
    await press('ArrowUp', minutes());
    expect(host.at.value).toBe('2026-03-05T23:10');
    await spin(minutes(), '07');
    byLabel('Decrease minutes').click();
    await settle();
    expect(host.at.value).toBe('2026-03-05T23:05');
    await press('End', minutes());
    expect(minutes().value).toBe('59');
    await press('ArrowUp', minutes());
    expect(minutes().value).toBe('00');
    await press('ArrowDown', minutes());
    expect(minutes().value).toBe('55');

    const event = await press('ArrowUp', hours());
    expect(event.defaultPrevented).toBe(true);
    expect(host.at.value).toBe('2026-03-05T00:55');
    byLabel('Decrease hours').click();
    await settle();
    expect(host.at.value).toBe('2026-03-05T23:55');
    await press('Home', hours());
    expect(host.at.value).toBe('2026-03-05T00:55');

    // Emptied: the time is no longer there, and is not invented
    await spin(hours(), '');
    expect(host.at.value).toBeNull();
    expect(host.at.errors).toEqual({ incomplete: true });
    expect(input().value).toBe('05/03/2026');
    expect(hours().hasAttribute('aria-valuenow')).toBe(false);
  });

  it('closes with Done or Esc and gives the focus back to the button', async () => {
    await create('2026-03-05T09:30');
    await open();
    expect(done().textContent!.trim()).toBe('Done');
    done().click();
    await settle();
    expect(calendar()).toBeNull();
    expect(document.activeElement).toBe(button());
    await open();
    hours().focus();
    await press('Escape');
    expect(calendar()).toBeNull();
    expect(document.activeElement).toBe(button());
  });

  it('keeps the window around it open on the first Esc from the hours', async () => {
    const dialog = TestBed.createComponent(DialogHost);
    fixture = dialog as unknown as ComponentFixture<Host>;
    el = dialog.nativeElement as HTMLElement;
    await settle();
    await open();
    hours().focus();
    await press('Escape');
    expect(calendar()).toBeNull();
    expect(dialog.componentInstance.cancelled).toBe(0);
  });

  it('checks min and max, with and without a time', async () => {
    await create(null, (h) => {
      h.min.set('2026-03-10');
      h.max.set('2026-03-20T12:00');
    });
    await type('10/3/2026 00:00');
    expect(host.at.errors).toBeNull();
    await type('9/3/2026 23:59');
    expect(host.at.errors).toEqual({ minDate: { min: '2026-03-10' } });
    await type('20/3/2026 12:01');
    expect(host.at.errors).toEqual({ maxDate: { max: '2026-03-20T12:00' } });
  });

  it('checks again when min or max change', async () => {
    await create('2026-03-05T10:00');
    expect(host.at.errors).toBeNull();
    host.min.set('2026-03-10');
    await settle();
    expect(host.at.errors).toEqual({ minDate: { min: '2026-03-10' } });
    host.min.set(null);
    host.max.set('2026-03-01');
    await settle();
    expect(host.at.errors).toEqual({ maxDate: { max: '2026-03-01' } });
    host.max.set(null);
    await settle();
    expect(host.at.errors).toBeNull();
  });

  it('stays empty for a value with a time zone: the hour of another zone is never shown', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    for (const value of ['2026-03-05T09:30:00Z', '2026-03-05T09:30:00.123456+02:00']) {
      await create(value, (h) => h.min.set('2026-03-05T12:00'));
      expect(input().value, value).toBe('');
      await leave();
      // Kept as the form wrote it, and no limit is compared with another zone
      expect(host.at.value, value).toBe(value);
      expect(host.at.errors, value).toBeNull();
      expect(warn, value).toHaveBeenCalledWith(expect.stringContaining(value));
      fixture.destroy();
    }
    warn.mockRestore();
  });

  // Safari does not focus a clicked button and leaves the focus on the body: jsdom clicks the same way
  it('gives the focus to a clicked button of the panel when it was left nowhere', async () => {
    await create('2026-03-05T09:30');
    await open();
    (document.activeElement as HTMLElement).blur();
    byLabel('Next month').click();
    await settle();
    expect(document.activeElement).toBe(byLabel('Next month'));
    // Where the focus is somewhere, a click does not move it
    hours().focus();
    byLabel('Next month').click();
    await settle();
    expect(document.activeElement).toBe(hours());
    // A button that closes the panel leaves the focus on what opened it
    (document.activeElement as HTMLElement).blur();
    done().click();
    await settle();
    expect(document.activeElement).toBe(button());
  });

  it('is cleared by reset and by Clear, pending time included', async () => {
    await create();
    await type('5/3/2026');
    host.at.reset();
    await settle();
    expect(input().value).toBe('');
    expect(host.at.errors).toBeNull();
    host.at.addValidators(Validators.required);
    host.at.setValue('2026-03-05T09:30');
    await settle();
    await open();
    q<HTMLButtonElement>('.fmc-calendar-clear').click();
    await settle();
    expect(calendar()).toBeNull();
    expect(host.at.value).toBeNull();
    await open();
    expect(hours().value).toBe('');
  });
});
