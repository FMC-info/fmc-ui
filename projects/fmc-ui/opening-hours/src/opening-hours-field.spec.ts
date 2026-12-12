import { ChangeDetectionStrategy, Component, LOCALE_ID, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { FmcDialog } from '@fmc/ui/dialog';
import type { FmcHoursServerErrors, FmcWeeklyHours } from './hours-logic';
import { FmcOpeningHoursField } from './opening-hours-field';

@Component({
  imports: [ReactiveFormsModule, FmcOpeningHoursField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-opening-hours-field
      fieldId="h"
      label="Opening hours"
      help="Times of the shop"
      [serverErrors]="server()"
      [readonly]="locked()"
      [formControl]="hours"
    />
  `,
})
class Host {
  readonly hours = new FormControl<FmcWeeklyHours | null>(null);
  readonly server = signal<FmcHoursServerErrors | null>(null);
  readonly locked = signal(false);
}

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const closedDay = { all_day: false, intervals: [] };

function week(overrides: Record<string, unknown> = {}): FmcWeeklyHours {
  return {
    ...Object.fromEntries(DAYS.map((d) => [d, closedDay])),
    ...overrides,
  } as unknown as FmcWeeklyHours;
}

describe('fmc-opening-hours-field', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;

  const settle = () => {
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
  };
  const byId = <T extends HTMLElement>(id: string) => el.querySelector<T>(`[id="${id}"]`)!;
  const dayBox = (day: string) =>
    byId(`h-${day}-legend`).closest<HTMLFieldSetElement>('fieldset.fmc-hours-day')!;
  const sw = (day: string) => byId<HTMLButtonElement>(`h-${day}-switch`);
  const opens = (day: string, i = 0) => byId<HTMLInputElement>(`h-${day}-${i}-opens`);
  const closes = (day: string, i = 0) => byId<HTMLInputElement>(`h-${day}-${i}-closes`);
  const click = (target: HTMLElement) => {
    target.click();
    settle();
  };
  const type = (input: HTMLInputElement, value: string) => {
    input.value = value;
    input.dispatchEvent(new Event('change'));
    settle();
  };
  const buttonByText = (scope: ParentNode, text: string) =>
    [...scope.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.textContent!.trim() === text,
    )!;
  const status = () => el.querySelector('[role="status"]')!.textContent!.trim();
  const errorsOf = (scope: ParentNode) =>
    [...scope.querySelectorAll('.fmc-field-error')].map((e) => e.textContent!.trim());

  beforeEach(() => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    settle();
  });

  describe('the value', () => {
    it('shows seven closed days from Monday for an empty value', () => {
      const names = [...el.querySelectorAll('.fmc-hours-day-name')].map((n) => n.textContent);
      expect(names).toEqual([
        'Monday',
        'Tuesday',
        'Wednesday',
        'Thursday',
        'Friday',
        'Saturday',
        'Sunday',
      ]);
      expect(DAYS.every((d) => sw(d).getAttribute('aria-checked') === 'false')).toBe(true);
      expect(sw('monday').textContent!.trim()).toBe('Closed');
      expect(sw('monday').getAttribute('role')).toBe('switch');
      expect(sw('monday').type).toBe('button');
    });

    it('reads a written value: intervals, 24 hours, missing days closed', () => {
      host.hours.setValue({
        monday: { all_day: false, intervals: [{ opens: '09:00', closes: '13:00' }] },
        friday: { all_day: true, intervals: [] },
      } as unknown as FmcWeeklyHours);
      settle();
      expect(sw('monday').getAttribute('aria-checked')).toBe('true');
      expect(opens('monday').value).toBe('09:00');
      expect(closes('monday').value).toBe('13:00');
      expect(sw('tuesday').getAttribute('aria-checked')).toBe('false');
      expect(sw('friday').getAttribute('aria-checked')).toBe('true');
      expect(
        dayBox('friday').querySelector<HTMLInputElement>('input[type=checkbox]')!.checked,
      ).toBe(true);
      expect(dayBox('friday').querySelector('input[type=time]')).toBeNull();
    });

    it('opening a closed day proposes 09:00-18:00 and emits the whole week', () => {
      click(sw('tuesday'));
      expect(host.hours.value).toEqual(
        week({ tuesday: { all_day: false, intervals: [{ opens: '09:00', closes: '18:00' }] } }),
      );
      expect(sw('tuesday').textContent!.trim()).toBe('Open');
      expect(opens('tuesday').value).toBe('09:00');
      expect(opens('tuesday').type).toBe('time');
      expect(opens('tuesday').step).toBe('300');
    });

    it('closing and reopening the same day gives back the same intervals', () => {
      click(sw('monday'));
      type(opens('monday'), '08:30');
      type(closes('monday'), '12:00');
      click(buttonByText(dayBox('monday'), 'Add interval'));
      click(sw('monday'));
      expect(host.hours.value!.monday).toEqual(closedDay);
      click(sw('monday'));
      expect(host.hours.value!.monday.intervals).toEqual([
        { opens: '08:30', closes: '12:00' },
        { opens: '13:00', closes: '14:00' },
      ]);
    });

    it('«Open 24 hours» empties the intervals and unchecking brings them back', () => {
      click(sw('monday'));
      type(opens('monday'), '10:00');
      const all = dayBox('monday').querySelector<HTMLInputElement>('input[type=checkbox]')!;
      click(all);
      expect(host.hours.value!.monday).toEqual({ all_day: true, intervals: [] });
      expect(dayBox('monday').querySelector('input[type=time]')).toBeNull();
      click(dayBox('monday').querySelector<HTMLInputElement>('input[type=checkbox]')!);
      expect(host.hours.value!.monday).toEqual({
        all_day: false,
        intervals: [{ opens: '10:00', closes: '18:00' }],
      });
    });

    it('closing a 24 hour day and reopening it gives 24 hours back', () => {
      click(sw('monday'));
      click(dayBox('monday').querySelector<HTMLInputElement>('input[type=checkbox]')!);
      click(sw('monday'));
      expect(host.hours.value!.monday).toEqual(closedDay);
      click(sw('monday'));
      expect(host.hours.value!.monday).toEqual({ all_day: true, intervals: [] });
    });

    it('does not change the value it was given, and a form reset closes everything', () => {
      const given = week({
        monday: { all_day: false, intervals: [{ opens: '09:00', closes: '13:00' }] },
      });
      const copy = JSON.parse(JSON.stringify(given));
      host.hours.setValue(given);
      settle();
      type(closes('monday'), '14:00');
      expect(given).toEqual(copy);
      host.hours.reset();
      settle();
      expect(sw('monday').getAttribute('aria-checked')).toBe('false');
    });
  });

  describe('intervals', () => {
    beforeEach(() => click(sw('tuesday')));

    it('names the fields with the day and the number of the interval', () => {
      click(buttonByText(dayBox('tuesday'), 'Add interval'));
      expect(opens('tuesday', 1).getAttribute('aria-label')).toBe(
        'Tuesday, interval 2, opening time',
      );
      expect(closes('tuesday', 1).getAttribute('aria-label')).toBe(
        'Tuesday, interval 2, closing time',
      );
      expect(dayBox('tuesday').querySelector('.fmc-hours-remove')!.getAttribute('aria-label')).toBe(
        'Remove interval 1: Tuesday',
      );
    });

    it('the switch is named by the day, always; the visible Open/Closed follows aria-checked', () => {
      const button = sw('tuesday');
      expect(button.getAttribute('aria-labelledby')).toBe('h-tuesday-legend');
      expect(button.textContent!.trim()).toBe('Open');
      expect(button.getAttribute('aria-checked')).toBe('true');
      click(button);
      expect(button.getAttribute('aria-labelledby')).toBe('h-tuesday-legend');
      expect(button.textContent!.trim()).toBe('Closed');
      expect(button.getAttribute('aria-checked')).toBe('false');
    });

    it('reads the hour at every input and at change, and ignores an hour written halfway', () => {
      const field = opens('tuesday');
      const seen: unknown[] = [];
      host.hours.valueChanges.subscribe((v) => seen.push(v!.tuesday.intervals[0].opens));
      field.value = '10:00';
      field.dispatchEvent(new Event('input'));
      settle();
      expect(seen).toEqual(['10:00']);
      // Same value on change: nothing new is emitted
      field.dispatchEvent(new Event('change'));
      expect(seen).toEqual(['10:00']);
      // Half written: empty value but badInput, the model keeps the last full hour
      field.value = '';
      Object.defineProperty(field, 'validity', { value: { badInput: true }, configurable: true });
      field.dispatchEvent(new Event('input'));
      settle();
      // The model keeps the last full hour; the only emission is the new validity
      expect(host.hours.value!.tuesday.intervals[0].opens).toBe('10:00');
      expect(seen).toEqual(['10:00', '10:00']);
      // Leaving the field like that: the hour counts as missing
      field.dispatchEvent(new Event('blur'));
      settle();
      expect(host.hours.value!.tuesday.intervals[0].opens).toBe('');
      expect(errorsOf(dayBox('tuesday'))).toEqual(['Enter both times.']);
    });

    it('is invalid while an hour is written halfway, even without leaving the field', () => {
      const field = opens('tuesday');
      const seen: unknown[] = [];
      host.hours.valueChanges.subscribe((v) => seen.push(v));
      expect(host.hours.valid).toBe(true);
      field.value = '';
      Object.defineProperty(field, 'validity', { value: { badInput: true }, configurable: true });
      field.dispatchEvent(new Event('input'));
      settle();
      // No blur: the form would be sent now with the old hour in the model
      expect(host.hours.invalid).toBe(true);
      expect(host.hours.errors).toHaveProperty('openingHours');
      expect(host.hours.value!.tuesday.intervals[0].opens).toBe('09:00');
      expect(errorsOf(dayBox('tuesday'))).toEqual(['Enter both times.']);
      expect(opens('tuesday').getAttribute('aria-invalid')).toBe('true');
      expect(closes('tuesday').getAttribute('aria-invalid')).toBe('true');
      // More half-written events: the state does not change, so nothing is emitted again
      field.dispatchEvent(new Event('input'));
      field.dispatchEvent(new Event('change'));
      expect(seen).toHaveLength(1);
      // A complete hour makes it valid again, with one emission
      Object.defineProperty(field, 'validity', { value: { badInput: false }, configurable: true });
      field.value = '11:00';
      field.dispatchEvent(new Event('input'));
      settle();
      expect(host.hours.valid).toBe(true);
      expect(host.hours.value!.tuesday.intervals[0].opens).toBe('11:00');
      expect(seen).toHaveLength(2);
      expect(errorsOf(dayBox('tuesday'))).toEqual([]);
    });

    it('one emission for each edit, and none for a repeated value', () => {
      const seen: unknown[] = [];
      host.hours.valueChanges.subscribe((v) => seen.push(v));
      type(closes('tuesday'), '17:00');
      expect(seen).toHaveLength(1);
      click(buttonByText(dayBox('tuesday'), 'Add interval'));
      expect(seen).toHaveLength(2);
      click(sw('tuesday'));
      expect(seen).toHaveLength(3);
    });

    it('announces a removed interval, and says it again the second time', () => {
      click(buttonByText(dayBox('tuesday'), 'Add interval'));
      click(dayBox('tuesday').querySelectorAll<HTMLButtonElement>('.fmc-hours-remove')[1]);
      expect(status()).toBe('Interval 2 of Tuesday removed.');
      click(buttonByText(dayBox('tuesday'), 'Add interval'));
      const observer = new MutationObserver(() => undefined);
      observer.observe(el.querySelector('[role="status"]')!, {
        characterData: true,
        characterDataOldValue: true,
        childList: true,
        subtree: true,
      });
      click(dayBox('tuesday').querySelectorAll<HTMLButtonElement>('.fmc-hours-remove')[1]);
      // The region is emptied first and written again: the same words are read again
      const olds = observer.takeRecords().map((r) => r.oldValue);
      observer.disconnect();
      expect(olds).toEqual(['Interval 2 of Tuesday removed.', '']);
      expect(status()).toBe('Interval 2 of Tuesday removed.');
    });

    it('«Add interval» adds one after the last and focuses its opening field', () => {
      click(buttonByText(dayBox('tuesday'), 'Add interval'));
      expect(host.hours.value!.tuesday.intervals).toEqual([
        { opens: '09:00', closes: '18:00' },
        { opens: '19:00', closes: '20:00' },
      ]);
      expect(document.activeElement).toBe(opens('tuesday', 1));
      expect(host.hours.valid).toBe(true);
    });

    it('removing an interval focuses its neighbour; the last one closes the day', () => {
      click(buttonByText(dayBox('tuesday'), 'Add interval'));
      click(buttonByText(dayBox('tuesday'), 'Add interval'));
      expect(host.hours.value!.tuesday.intervals).toHaveLength(3);
      click(dayBox('tuesday').querySelectorAll<HTMLButtonElement>('.fmc-hours-remove')[1]);
      expect(host.hours.value!.tuesday.intervals).toHaveLength(2);
      expect(document.activeElement).toBe(opens('tuesday', 1));
      click(dayBox('tuesday').querySelectorAll<HTMLButtonElement>('.fmc-hours-remove')[1]);
      expect(document.activeElement).toBe(opens('tuesday', 0));
      click(dayBox('tuesday').querySelector<HTMLButtonElement>('.fmc-hours-remove')!);
      expect(host.hours.value!.tuesday).toEqual(closedDay);
      expect(sw('tuesday').getAttribute('aria-checked')).toBe('false');
      expect(document.activeElement).toBe(sw('tuesday'));
    });

    it('says «(next day)» when closing is after midnight, and not for 00:00', () => {
      type(opens('tuesday'), '22:00');
      type(closes('tuesday'), '02:00');
      expect(dayBox('tuesday').textContent).toContain('(next day)');
      expect(host.hours.valid).toBe(true);
      type(closes('tuesday'), '00:00');
      expect(dayBox('tuesday').textContent).not.toContain('(next day)');
      expect(host.hours.valid).toBe(true);
    });

    it('does not touch another day', () => {
      type(closes('tuesday'), '17:00');
      expect(host.hours.value!.monday).toEqual(closedDay);
      expect(host.hours.value!.wednesday).toEqual(closedDay);
    });

    it('every button has an explicit type', () => {
      expect(
        [...el.querySelectorAll('button')].every((b) => b.getAttribute('type') === 'button'),
      ).toBe(true);
    });
  });

  describe('immediate checks', () => {
    beforeEach(() => click(sw('tuesday')));

    it('opening equal to closing: error next to the interval, field invalid and described', () => {
      type(closes('tuesday'), '09:00');
      const box = dayBox('tuesday');
      expect(errorsOf(box)).toEqual(['Opening and closing times must be different.']);
      expect(opens('tuesday').getAttribute('aria-invalid')).toBe('true');
      expect(closes('tuesday').getAttribute('aria-invalid')).toBe('true');
      const described = opens('tuesday').getAttribute('aria-describedby')!;
      expect(byId(described).textContent).toContain('must be different');
      expect(host.hours.invalid).toBe(true);
      expect(host.hours.errors).toHaveProperty('openingHours');
      type(closes('tuesday'), '17:00');
      expect(host.hours.valid).toBe(true);
      expect(opens('tuesday').getAttribute('aria-invalid')).toBeNull();
    });

    it('a missing time', () => {
      type(opens('tuesday'), '');
      expect(errorsOf(dayBox('tuesday'))).toEqual(['Enter both times.']);
      expect(host.hours.invalid).toBe(true);
      expect(host.hours.value!.tuesday.intervals[0]).toEqual({ opens: '', closes: '18:00' });
    });

    it('overlapping intervals of the same day, and touching ones are fine', () => {
      click(buttonByText(dayBox('tuesday'), 'Add interval'));
      type(opens('tuesday', 1), '12:00');
      type(closes('tuesday', 1), '20:00');
      expect(errorsOf(dayBox('tuesday'))).toEqual([
        'This interval overlaps another interval of the same day.',
      ]);
      expect(byId('h-tuesday-1-error')).not.toBeNull();
      type(opens('tuesday', 1), '18:00');
      expect(errorsOf(dayBox('tuesday'))).toEqual([]);
      expect(host.hours.valid).toBe(true);
    });

    it('an interval that spills over from the day before, also from Sunday to Monday', () => {
      click(sw('sunday'));
      type(opens('sunday'), '22:00');
      type(closes('sunday'), '03:00');
      click(sw('monday'));
      type(opens('monday'), '02:00');
      type(closes('monday'), '08:00');
      expect(errorsOf(dayBox('monday'))).toEqual([
        'This overlaps the interval that continues from Sunday.',
      ]);
      expect(host.hours.invalid).toBe(true);
    });

    it('a 24 hour day after an interval that spills over: error on the day', () => {
      click(sw('monday'));
      type(opens('monday'), '22:00');
      type(closes('monday'), '02:00');
      click(dayBox('tuesday').querySelector<HTMLInputElement>('input[type=checkbox]')!);
      expect(errorsOf(dayBox('tuesday'))).toEqual([
        'This overlaps the interval that continues from Monday.',
      ]);
      expect(dayBox('tuesday').getAttribute('aria-describedby')).toBe('h-tuesday-error');
    });
  });

  describe('server errors', () => {
    beforeEach(() => {
      click(sw('tuesday'));
      click(buttonByText(dayBox('tuesday'), 'Add interval'));
      click(sw('friday'));
      host.server.set({ tuesday: { '1': ['Bad second interval.'] }, friday: ['Bad friday.'] });
      settle();
    });

    it('shows each one on the right day and interval, and keeps the control invalid', () => {
      expect(errorsOf(dayBox('tuesday'))).toEqual(['Bad second interval.']);
      expect(byId('h-tuesday-1-error').textContent).toContain('Bad second interval.');
      expect(opens('tuesday', 1).getAttribute('aria-invalid')).toBe('true');
      expect(opens('tuesday', 0).getAttribute('aria-invalid')).toBeNull();
      expect(errorsOf(dayBox('friday'))).toEqual(['Bad friday.']);
      expect(host.hours.invalid).toBe(true);
      expect(host.hours.errors).toHaveProperty('openingHoursServer');
    });

    it('removes the errors of a day when the user changes that day, not of the others', () => {
      type(closes('tuesday', 1), '21:00');
      expect(errorsOf(dayBox('tuesday'))).toEqual([]);
      expect(errorsOf(dayBox('friday'))).toEqual(['Bad friday.']);
      expect(host.hours.invalid).toBe(true);
      click(sw('friday'));
      expect(errorsOf(dayBox('friday'))).toEqual([]);
      expect(host.hours.valid).toBe(true);
    });

    it('shows new errors from the server again', () => {
      type(closes('tuesday', 1), '21:00');
      host.server.set({ tuesday: ['Again.'] });
      settle();
      expect(errorsOf(dayBox('tuesday'))).toEqual(['Again.']);
      expect(host.hours.invalid).toBe(true);
    });
  });

  describe('copy to other days', () => {
    beforeEach(() => {
      click(sw('monday'));
      click(buttonByText(dayBox('monday'), 'Copy to other days'));
    });

    it('opens a box with the other days and focuses inside it', () => {
      const panel = dayBox('monday').querySelector('.fmc-hours-copy')!;
      expect(panel.textContent).toContain('Copy Monday to:');
      expect(panel.querySelectorAll('input[type=checkbox]')).toHaveLength(6);
      const labels = [...panel.querySelectorAll('label')].map((l) => l.textContent!.trim());
      expect(labels).toEqual(['Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
      expect(panel.contains(document.activeElement)).toBe(true);
      expect(buttonByText(panel, 'Copy').disabled).toBe(true);
    });

    it('«Monday to Friday» ticks Tuesday to Friday, not Monday', () => {
      const panel = dayBox('monday').querySelector('.fmc-hours-copy')!;
      click(buttonByText(panel, 'Monday to Friday'));
      const ticked = [...panel.querySelectorAll<HTMLInputElement>('input:checked')].map((i) =>
        i.parentElement!.textContent!.trim(),
      );
      expect(ticked).toEqual(['Tuesday', 'Wednesday', 'Thursday', 'Friday']);
      click(buttonByText(panel, 'All days'));
      expect(panel.querySelectorAll('input:checked')).toHaveLength(6);
    });

    it('confirming copies the day, announces it and gives the focus back to the button', () => {
      const panel = dayBox('monday').querySelector('.fmc-hours-copy')!;
      type(closes('monday'), '17:00');
      const boxes = [
        ...dayBox('monday').querySelectorAll<HTMLInputElement>('.fmc-hours-copy input'),
      ];
      click(boxes[0]);
      click(boxes[5]);
      click(buttonByText(dayBox('monday').querySelector('.fmc-hours-copy')!, 'Copy'));
      expect(host.hours.value!.tuesday).toEqual({
        all_day: false,
        intervals: [{ opens: '09:00', closes: '17:00' }],
      });
      expect(host.hours.value!.sunday).toEqual(host.hours.value!.monday);
      expect(host.hours.value!.sunday.intervals).not.toBe(host.hours.value!.monday.intervals);
      expect(host.hours.value!.wednesday).toEqual(closedDay);
      expect(dayBox('monday').querySelector('.fmc-hours-copy')).toBeNull();
      expect(document.activeElement).toBe(byId('h-monday-copy'));
      expect(status()).toBe('Monday copied to: Tuesday, Sunday.');
      expect(panel.isConnected).toBe(false);
    });

    it('«Cancel» and Escape close the box and change nothing', () => {
      const before = JSON.stringify(host.hours.value);
      const panel = dayBox('monday').querySelector('.fmc-hours-copy')!;
      click(panel.querySelector<HTMLInputElement>('input')!);
      click(buttonByText(panel, 'Cancel'));
      expect(dayBox('monday').querySelector('.fmc-hours-copy')).toBeNull();
      expect(document.activeElement).toBe(byId('h-monday-copy'));
      expect(JSON.stringify(host.hours.value)).toBe(before);
      click(byId('h-monday-copy'));
      dayBox('monday')
        .querySelector('.fmc-hours-copy')!
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      settle();
      expect(dayBox('monday').querySelector('.fmc-hours-copy')).toBeNull();
    });
  });

  describe('read only and disabled', () => {
    it('read only: a readable list of the days with their hours, no controls', () => {
      host.hours.setValue(
        week({
          monday: {
            all_day: false,
            intervals: [
              { opens: '09:00', closes: '13:00' },
              { opens: '22:00', closes: '02:00' },
            ],
          },
          sunday: { all_day: true, intervals: [] },
        }),
      );
      host.locked.set(true);
      settle();
      const rows = [...el.querySelectorAll('.fmc-hours-list-row')].map(
        (r) => `${r.querySelector('dt')!.textContent}|${r.querySelector('dd')!.textContent}`,
      );
      expect(rows[0]).toBe('Monday|09:00–13:00, 22:00–02:00 (next day)');
      expect(rows[1]).toBe('Tuesday|Closed');
      expect(rows[6]).toBe('Sunday|Open 24 hours');
      expect(el.querySelector('button, input')).toBeNull();
    });

    it('disabled by the form: every control is disabled', () => {
      click(sw('monday'));
      host.hours.disable();
      settle();
      const controls = [
        ...el.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button, input'),
      ];
      expect(controls.length).toBeGreaterThan(10);
      expect(controls.every((c) => c.disabled)).toBe(true);
    });
  });

  describe('the form writes a value', () => {
    it('forgets what the field remembered, the copy box and the announcement', () => {
      click(sw('monday'));
      type(closes('monday'), '12:00');
      click(sw('monday'));
      click(sw('tuesday'));
      click(buttonByText(dayBox('tuesday'), 'Copy to other days'));
      click(dayBox('tuesday').querySelector<HTMLInputElement>('.fmc-hours-copy input')!);
      click(buttonByText(dayBox('tuesday').querySelector('.fmc-hours-copy')!, 'Copy'));
      expect(status()).not.toBe('');
      click(buttonByText(dayBox('tuesday'), 'Copy to other days'));
      expect(dayBox('tuesday').querySelector('.fmc-hours-copy')).not.toBeNull();
      host.hours.reset();
      settle();
      expect(dayBox('tuesday').querySelector('.fmc-hours-copy')).toBeNull();
      expect(status()).toBe('');
      click(sw('monday'));
      expect(host.hours.value!.monday.intervals).toEqual([{ opens: '09:00', closes: '18:00' }]);
    });

    it('server errors are shown for the first value and gone once the form writes another', () => {
      host.server.set({ friday: ['Bad friday.'] });
      settle();
      expect(errorsOf(dayBox('friday'))).toEqual(['Bad friday.']);
      host.hours.reset();
      settle();
      expect(errorsOf(dayBox('friday'))).toEqual([]);
      expect(host.hours.valid).toBe(true);
      host.server.set({ friday: ['Bad friday.'] });
      settle();
      expect(errorsOf(dayBox('friday'))).toEqual(['Bad friday.']);
    });
  });

  it('a field that gets disabled closes the copy box', () => {
    click(sw('monday'));
    click(buttonByText(dayBox('monday'), 'Copy to other days'));
    expect(dayBox('monday').querySelector('.fmc-hours-copy')).not.toBeNull();
    host.hours.disable();
    settle();
    expect(dayBox('monday').querySelector('.fmc-hours-copy')).toBeNull();
    host.hours.enable();
    settle();
    expect(dayBox('monday').querySelector('.fmc-hours-copy')).toBeNull();
  });

  it('shows the label and the help', () => {
    expect(el.querySelector('legend')!.textContent).toContain('Opening hours');
    expect(el.querySelector('.fmc-field-help')!.textContent).toBe('Times of the shop');
  });
});

@Component({
  imports: [ReactiveFormsModule, FmcOpeningHoursField, FmcDialog],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-dialog [visible]="true" header="Hours" (closed)="closes.set(closes() + 1)">
      <fmc-opening-hours-field fieldId="d" label="Opening hours" [formControl]="hours" />
    </fmc-dialog>
  `,
})
class DialogHost {
  readonly hours = new FormControl<FmcWeeklyHours | null>(week());
  readonly closes = signal(0);
}

describe('fmc-opening-hours-field inside a dialog', () => {
  it('Escape in the copy box closes only the box: default prevented, the dialog stays', () => {
    const fixture = TestBed.createComponent(DialogHost);
    const el = fixture.nativeElement as HTMLElement;
    const settle = () => {
      fixture.detectChanges();
      TestBed.tick();
      fixture.detectChanges();
    };
    settle();
    el.querySelector<HTMLButtonElement>('[id="d-monday-switch"]')!.click();
    settle();
    el.querySelector<HTMLButtonElement>('[id="d-monday-copy"]')!.click();
    settle();
    const panel = el.querySelector('.fmc-hours-copy')!;
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    panel.querySelector('input')!.dispatchEvent(escape);
    settle();
    expect(escape.defaultPrevented).toBe(true);
    expect(el.querySelector('.fmc-hours-copy')).toBeNull();
    expect(fixture.componentInstance.closes()).toBe(0);
    // A second Escape, with the box already closed, is the dialog's own
    const second = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    el.querySelector('[id="d-monday-switch"]')!.dispatchEvent(second);
    expect(fixture.componentInstance.closes()).toBe(1);
  });
});

describe('fmc-opening-hours-field opened with server errors', () => {
  it('opening it emits nothing and leaves the form untouched and pristine', () => {
    const fixture = TestBed.createComponent(Host);
    const seen: unknown[] = [];
    fixture.componentInstance.hours.valueChanges.subscribe((v) => seen.push(v));
    fixture.componentInstance.server.set({ friday: ['Bad friday.'] });
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    expect(seen).toEqual([]);
    expect(fixture.componentInstance.hours.dirty).toBe(false);
    expect(fixture.componentInstance.hours.touched).toBe(false);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Bad friday.');
  });
});

describe('fmc-opening-hours-field in Italian', () => {
  it('names the days with the language of the app', () => {
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'it' }] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const names = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll('.fmc-hours-day-name'),
    ].map((n) => n.textContent);
    expect(names).toEqual([
      'Lunedì',
      'Martedì',
      'Mercoledì',
      'Giovedì',
      'Venerdì',
      'Sabato',
      'Domenica',
    ]);
  });
});
