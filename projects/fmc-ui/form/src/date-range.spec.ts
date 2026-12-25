import { ChangeDetectionStrategy, Component, LOCALE_ID, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { setDateField } from '@fmc/ui/testing';
import { FMC_FORM_TEXTS_EN as T } from '@fmc/ui/texts';
import { FmcDateRangeField, type FmcDateRange } from './date-range-field';
import { FMC_TODAY } from '@fmc/ui/texts';

@Component({
  imports: [ReactiveFormsModule, FmcDateRangeField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <form [formGroup]="form">
      <fmc-date-range-field
        fieldId="period"
        name="period"
        label="Period"
        [required]="required()"
        [withTime]="withTime()"
        [min]="min()"
        [max]="max()"
        formControlName="period"
      />
    </form>
    <button type="button" id="elsewhere">Elsewhere</button>
  `,
})
class Host {
  readonly required = signal(false);
  readonly withTime = signal(false);
  readonly min = signal<string | null>(null);
  readonly max = signal<string | null>(null);
  readonly form = new FormGroup({ period: new FormControl<FmcDateRange | null>(null) });
}

describe('fmc-date-range-field (U31)', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;
  let seen: (FmcDateRange | null)[];

  const settle = async () => {
    for (let round = 0; round < 3; round++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
  };
  const q = <E extends Element = HTMLElement>(selector: string) => el.querySelector<E>(selector)!;
  const control = () => host.form.controls.period;
  const from = () => q<HTMLInputElement>('#period-from');
  const to = () => q<HTMLInputElement>('#period-to');
  const text = (id: string) => el.querySelector(`#${id}-error`)?.textContent?.trim() ?? null;
  const errors = () =>
    [...el.querySelectorAll('.fmc-field-error')].map((e) => e.textContent!.trim());
  const write = async (input: HTMLInputElement, value: string | null) => {
    setDateField(input, value);
    await settle();
  };
  const focus = async (element: HTMLElement) => {
    element.focus();
    await settle();
  };
  const create = async (value: FmcDateRange | null = null, init?: (h: Host) => void) => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    control().setValue(value);
    init?.(host);
    seen = [];
    control().valueChanges.subscribe((v) => seen.push(v));
    await settle();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: LOCALE_ID, useValue: 'it' },
        { provide: FMC_TODAY, useValue: () => '2026-03-18' },
      ],
    });
  });

  afterEach(() => el.remove());

  it('is a named group of two date fields, «From» and «To», each with its calendar', async () => {
    await create({ from: '2026-03-05', to: '2026-03-20' });
    const group = q('fieldset');
    expect(q(`#${group.getAttribute('aria-labelledby')}`).textContent!.trim()).toBe('Period');
    expect(q('label[for="period-from"]').textContent!.trim()).toBe('From');
    expect(q('label[for="period-to"]').textContent!.trim()).toBe('To');
    expect(el.querySelectorAll('.fmc-date-button')).toHaveLength(2);
    expect(from().value).toBe('05/03/2026');
    expect(to().value).toBe('20/03/2026');
    expect(q<HTMLInputElement>('input[type="hidden"][name="period-from"]').value).toBe(
      '2026-03-05',
    );
    expect(q<HTMLInputElement>('input[type="hidden"][name="period-to"]').value).toBe('2026-03-20');
    expect(control().errors).toBeNull();
    // Writing the value does not emit it back
    expect(seen).toEqual([]);
  });

  it('gives {from, to} in ISO, and null when both ends are empty', async () => {
    await create();
    await write(from(), '5/3/2026');
    expect(control().value).toEqual({ from: '2026-03-05', to: null });
    await write(to(), '20/3/2026');
    expect(control().value).toEqual({ from: '2026-03-05', to: '2026-03-20' });
    await write(from(), null);
    await write(to(), null);
    expect(control().value).toBeNull();
  });

  it('refuses a start after the end, with one message of the group', async () => {
    await create();
    await write(from(), '20/3/2026');
    await write(to(), '5/3/2026');
    expect(control().value).toEqual({ from: '2026-03-20', to: '2026-03-05' });
    expect(control().errors).toEqual({ dateRange: true });
    await focus(to());
    await focus(q('#elsewhere'));
    expect(errors()).toEqual([T.dateRange]);
    expect(text('period')).toBe(T.dateRange);
    expect(q('fieldset').getAttribute('aria-describedby')).toContain('period-error');
    // Both ends take the look and the state of a field in error, with no message of their own
    for (const input of [from(), to()]) {
      expect(input.getAttribute('aria-invalid')).toBe('true');
    }
    await write(to(), '20/3/2026');
    expect(control().errors).toBeNull();
    expect(errors()).toEqual([]);
    expect(from().hasAttribute('aria-invalid')).toBe(false);
  });

  it('takes a range open on one side, unless it is required', async () => {
    await create();
    await write(to(), '20/3/2026');
    expect(control().errors).toBeNull();
    host.required.set(true);
    await settle();
    await write(to(), '21/3/2026');
    expect(control().errors).toEqual({ required: true });
    control().markAllAsTouched();
    await settle();
    expect(errors()).toEqual([T.requiredRange]);
    expect(from().getAttribute('aria-required')).toBe('true');
    expect(to().getAttribute('aria-required')).toBe('true');
    // Only the missing end is wrong
    expect(from().getAttribute('aria-invalid')).toBe('true');
    expect(to().hasAttribute('aria-invalid')).toBe(false);
    await write(from(), '1/3/2026');
    expect(control().errors).toBeNull();
  });

  it('says one message for an empty required range', async () => {
    await create(null, (h) => {
      h.required.set(true);
      h.form.controls.period.addValidators(Validators.required);
    });
    control().markAllAsTouched();
    await settle();
    expect(errors()).toEqual([T.requiredRange]);
  });

  it('is invalid with an end half written, said under that end', async () => {
    await create();
    await write(from(), '5/3/2026');
    await write(to(), '20/');
    expect(control().value).toEqual({ from: '2026-03-05', to: null });
    expect(control().errors).toEqual({ to: { incomplete: true } });
    expect(errors()).toEqual([]);
    control().markAllAsTouched();
    await settle();
    expect(errors()).toEqual([T.incompleteDate]);
    expect(text('period-to')).toBe(T.incompleteDate);
    await write(to(), null);
    expect(control().errors).toBeNull();
  });

  it('marks the group touched only when the focus leaves both ends', async () => {
    await create(null, (h) => h.required.set(true));
    await focus(from());
    await focus(to());
    expect(control().touched).toBe(false);
    await focus(q('#elsewhere'));
    expect(control().touched).toBe(true);
    expect(errors()).toEqual([T.requiredRange]);
  });

  it('takes the time and the limits, on both ends', async () => {
    await create(null, (h) => {
      h.withTime.set(true);
      h.min.set('2026-03-10');
      h.max.set('2026-03-20');
    });
    expect(from().getAttribute('placeholder')).toBe('dd/mm/yyyy hh:mm');
    await write(from(), '15/3/2026 10:00');
    await write(to(), '15/3/2026 09:00');
    expect(control().errors).toEqual({ dateRange: true });
    await write(to(), '15/3/2026');
    expect(control().errors).toEqual({ to: { incomplete: true } });
    await write(to(), '21/3/2026 09:00');
    expect(control().errors).toEqual({ to: { maxDate: { max: '2026-03-20' } } });
    await write(to(), '20/3/2026 23:00');
    expect(control().errors).toBeNull();
    expect(control().value).toEqual({ from: '2026-03-15T10:00', to: '2026-03-20T23:00' });
  });

  it('checks again when min or max change', async () => {
    await create({ from: '2026-03-05', to: '2026-03-12' });
    expect(control().errors).toBeNull();
    host.min.set('2026-03-10');
    await settle();
    expect(control().errors).toEqual({ from: { minDate: { min: '2026-03-10' } } });
    host.min.set(null);
    host.max.set('2026-03-10');
    await settle();
    expect(control().errors).toEqual({ to: { maxDate: { max: '2026-03-10' } } });
    host.max.set(null);
    await settle();
    expect(control().errors).toBeNull();
  });

  it('checks a saved value out of the limits from the start', async () => {
    await create({ from: '2026-03-01', to: '2026-03-12' }, (h) => h.min.set('2026-03-10'));
    expect(control().errors).toEqual({ from: { minDate: { min: '2026-03-10' } } });
  });

  it('is cleared by reset, also from a half written end, and follows disable', async () => {
    await create({ from: '2026-03-05', to: null });
    await write(to(), '20/');
    control().markAsTouched();
    await settle();
    control().reset();
    await settle();
    expect(from().value).toBe('');
    expect(to().value).toBe('');
    expect(control().errors).toBeNull();
    expect(errors()).toEqual([]);
    control().disable();
    await settle();
    expect(from().disabled).toBe(true);
    expect(to().disabled).toBe(true);
    control().enable();
    await settle();
    expect(to().disabled).toBe(false);
  });

  it('writes an end also by name with setDateField', async () => {
    await create();
    setDateField(q('fmc-date-range-field'), '2026-03-05', 'from');
    setDateField('fmc-date-range-field', '2026-03-20', 'to');
    await settle();
    expect(control().value).toEqual({ from: '2026-03-05', to: '2026-03-20' });
    expect(() => setDateField('fmc-date-range-field', '2026-03-20')).toThrow(/2 date fields/);
  });
});
