import { Component, ChangeDetectionStrategy } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { setDateField } from '@fmc/ui/testing';
import { FmcCheckboxField } from './checkbox-field';
import { FmcCheckboxGroupField } from './checkbox-group-field';
import { FmcDateField } from './date-field';
import { fmcErrorMessage, formatIsoDate, type FmcErrorContext } from './field-errors';
import { FmcFileField } from './file-field';
import { FMC_FORM_TEXTS_EN as T } from '@fmc/ui/texts';
import { FmcNumberField } from './number-field';
import { FmcSelectField } from './select-field';
import { FmcTextField } from './text-field';

const CTX: FmcErrorContext = {
  required: 'REQ',
  incomplete: 'HALF',
  formatNumber: (n) => String(n),
  formatDate: (d) => `[${d}]`,
};

describe('fmcErrorMessage', () => {
  it('gives the message of the first known key, with the limits in it', () => {
    expect(fmcErrorMessage({ required: true, email: true }, T, CTX)).toBe('REQ');
    expect(fmcErrorMessage({ email: true }, T, CTX)).toBe(T.email);
    expect(fmcErrorMessage({ minlength: { requiredLength: 20, actualLength: 3 } }, T, CTX)).toBe(
      'Enter at least 20 characters.',
    );
    expect(fmcErrorMessage({ maxlength: { requiredLength: 5 } }, T, CTX)).toBe(
      'Enter at most 5 characters.',
    );
    expect(fmcErrorMessage({ min: { min: 1, actual: 0 } }, T, CTX)).toBe(
      'Enter a value of at least 1.',
    );
    expect(fmcErrorMessage({ max: { max: 9 } }, T, CTX)).toBe('Enter a value of at most 9.');
    expect(fmcErrorMessage({ minDate: { min: '2026-01-01' } }, T, CTX)).toBe(
      'Enter a date from [2026-01-01] onwards.',
    );
    expect(fmcErrorMessage({ maxDate: { max: '2026-12-31' } }, T, CTX)).toBe(
      'Enter a date up to [2026-12-31].',
    );
  });

  it('puts a half-written value before the required error', () => {
    expect(fmcErrorMessage({ required: true, incomplete: true }, T, CTX)).toBe('HALF');
  });

  it('says nothing for the keys of the project or unknown ones, never a generic message', () => {
    expect(fmcErrorMessage({ passwordTooShort: true }, T, CTX)).toBeNull();
    expect(fmcErrorMessage({ whatever: { x: 1 } }, T, CTX)).toBeNull();
    expect(fmcErrorMessage(null, T, CTX)).toBeNull();
  });

  // As the date field writes it, four digits of the year: it refuses two
  it('writes an ISO date as the field of the page reads it, keeping the time', () => {
    expect(formatIsoDate('2026-12-09', 'it')).toBe('09/12/2026');
    expect(formatIsoDate('2026-12-09T10:30', 'en-US')).toBe('12/09/2026 10:30');
    expect(formatIsoDate('2026-12', 'it')).toBe('12/2026');
    expect(formatIsoDate('nonsense', 'it')).toBe('nonsense');
  });
});

@Component({
  imports: [
    ReactiveFormsModule,
    FmcTextField,
    FmcNumberField,
    FmcDateField,
    FmcSelectField,
    FmcCheckboxField,
    FmcCheckboxGroupField,
    FmcFileField,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <form [formGroup]="form">
      <fmc-text-field fieldId="name" label="Name" help="As on the ID" formControlName="name" />
      <fmc-text-field fieldId="mail" label="Email" type="email" formControlName="mail" />
      <fmc-text-field fieldId="pwd" label="Password" [error]="serverError" formControlName="pwd" />
      <fmc-number-field fieldId="qty" label="Quantity" formControlName="qty" />
      <fmc-date-field
        fieldId="day"
        label="Day"
        min="2026-01-01"
        max="2026-12-31"
        formControlName="day"
      />
      <fmc-date-field
        fieldId="at"
        label="At"
        withTime
        min="2026-01-01"
        max="2026-12-31"
        formControlName="withTime"
      />
      <fmc-select-field
        fieldId="kind"
        label="Kind"
        [options]="[{ value: 1, label: 'One' }]"
        formControlName="kind"
      />
      <fmc-checkbox-field fieldId="ok" label="I agree" formControlName="ok" />
      <fmc-checkbox-group-field
        fieldId="tags"
        label="Tags"
        [options]="[{ value: 1, label: 'A' }]"
        formControlName="tags"
      />
      <fmc-file-field fieldId="doc" label="Document" formControlName="doc" />
    </form>
  `,
})
class Host {
  serverError: string | null = null;
  readonly form = new FormGroup({
    name: new FormControl('', [Validators.required, Validators.minLength(2)]),
    mail: new FormControl('', Validators.email),
    pwd: new FormControl('', (c) => (c.value ? null : { passwordTooShort: true })),
    qty: new FormControl<number | null>(null, [Validators.min(1), Validators.max(9)]),
    day: new FormControl<string | null>(null),
    withTime: new FormControl<string | null>(null),
    kind: new FormControl<number | null>(null, Validators.required),
    ok: new FormControl(false, Validators.requiredTrue),
    tags: new FormControl<number[]>([], Validators.required),
    doc: new FormControl<File | null>(null, Validators.required),
  });
}

describe('errors shown by the fields', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;
  const error = (id: string) => el.querySelector(`#${id}-error`)?.textContent?.trim() ?? null;

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('waits until the field is touched', async () => {
    expect(error('name')).toBeNull();
    host.form.controls.name.markAsTouched();
    await fixture.whenStable();
    expect(error('name')).toBe(T.required);
    expect(el.querySelector('#name')!.getAttribute('aria-invalid')).toBe('true');
  });

  it('gives each kind of field its own required text, after markAllAsTouched', async () => {
    host.form.markAllAsTouched();
    await fixture.whenStable();
    expect(error('name')).toBe(T.required);
    expect(error('kind')).toBe(T.requiredSelect);
    expect(error('ok')).toBe(T.requiredCheckbox);
    expect(error('tags')).toBe(T.requiredGroup);
    expect(error('doc')).toBe(T.requiredFile);
  });

  it('explains email, length and limits, and follows the value', async () => {
    host.form.markAllAsTouched();
    host.form.patchValue({ name: 'A', mail: 'nope', qty: 12 });
    await fixture.whenStable();
    expect(error('name')).toBe('Enter at least 2 characters.');
    expect(error('mail')).toBe(T.email);
    expect(error('qty')).toBe('Enter a value of at most 9.');
    host.form.patchValue({ name: 'Al' });
    await fixture.whenStable();
    expect(error('name')).toBeNull();
  });

  it('keeps help and error visible together, both describing the field', async () => {
    host.form.controls.name.markAsTouched();
    await fixture.whenStable();
    expect(el.querySelector('#name-help')!.textContent).toBe('As on the ID');
    expect(el.querySelector('#name')!.getAttribute('aria-describedby')).toBe(
      'name-help name-error',
    );
  });

  it('leaves the keys of the project to the project, and its error always wins', async () => {
    host.form.controls.pwd.markAsTouched();
    await fixture.whenStable();
    expect(error('pwd')).toBeNull();
    host.serverError = 'Too common.';
    fixture.componentRef.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(error('pwd')).toBe('Too common.');
  });

  it('checks the date range, which typing can leave', async () => {
    host.form.controls.day.markAsTouched();
    host.form.controls.day.setValue('2025-12-31');
    await fixture.whenStable();
    expect(host.form.controls.day.errors).toEqual({ minDate: { min: '2026-01-01' } });
    expect(error('day')).toContain('Enter a date from');
    host.form.controls.day.setValue('2027-01-01');
    await fixture.whenStable();
    expect(error('day')).toContain('Enter a date up to');
  });

  it('accepts any time of the last and first day when the limits are dates only', async () => {
    const at = host.form.controls.withTime;
    at.setValue('2026-12-31T23:30');
    await fixture.whenStable();
    expect(at.errors).toBeNull();
    at.setValue('2026-01-01T00:00');
    expect(at.errors).toBeNull();
    at.setValue('2027-01-01T00:00');
    expect(at.errors).toEqual({ maxDate: { max: '2026-12-31' } });
  });

  it('says when a date is half written, checked again on leaving the field', async () => {
    const input = el.querySelector<HTMLInputElement>('#day')!;
    setDateField(input, '12/');
    expect(error('day')).toBeNull();
    input.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    expect(host.form.controls.day.errors).toEqual({ incomplete: true });
    expect(error('day')).toBe(T.incompleteDate);
  });
});
