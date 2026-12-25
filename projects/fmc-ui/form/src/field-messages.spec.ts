import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { FmcCheckboxGroupField } from './checkbox-group-field';
import { FmcDateField } from './date-field';
import { FmcDateRangeField } from './date-range-field';
import { fmcFieldError, type FmcFieldError } from './field-errors';
import { FmcTextField } from './text-field';

@Component({
  imports: [
    ReactiveFormsModule,
    FmcTextField,
    FmcDateField,
    FmcDateRangeField,
    FmcCheckboxGroupField,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-text-field fieldId="name" label="Name" [formControl]="name" [error]="error()" />
    <fmc-date-field
      fieldId="year"
      label="Year"
      mode="year"
      [formControl]="year"
      [error]="error()"
    />
    <fmc-date-range-field
      fieldId="period"
      label="Period"
      [formControl]="period"
      [error]="error()"
    />
    <fmc-checkbox-group-field
      fieldId="days"
      label="Days"
      [options]="[{ value: 1, label: 'Monday' }]"
      [formControl]="days"
      [error]="error()"
    />
  `,
})
class Host {
  readonly name = new FormControl('', Validators.required);
  readonly year = new FormControl<number | null>(null, Validators.required);
  readonly period = new FormControl(null);
  readonly days = new FormControl<number[]>([]);
  readonly error = signal<FmcFieldError>(null);
}

describe('fmcFieldError', () => {
  it('gives null, one text or a list, without the empty ones', () => {
    for (const none of [null, undefined, '', [], ['']]) {
      expect(fmcFieldError(none)).toBeNull();
    }
    expect(fmcFieldError('a')).toBe('a');
    expect(fmcFieldError(['', 'a'])).toBe('a');
    expect(fmcFieldError(['a', 'b'])).toEqual(['a', 'b']);
  });
});

describe('the errors of a field: several messages, announced only when the page gives them', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;

  const box = (id: string) => el.querySelector<HTMLElement>(`#${id}-error`);
  const items = (id: string) =>
    [...box(id)!.querySelectorAll('li')].map((item) => item.textContent!.trim());

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('shows the own error of a field without announcing it', async () => {
    host.name.markAsTouched();
    host.year.markAsTouched();
    await fixture.whenStable();

    expect(box('name')!.textContent).toContain('required');
    expect(box('name')!.getAttribute('role')).toBeNull();
    // The select inside a date field gets the message of the field around it: not news either
    expect(box('year')!.getAttribute('role')).toBeNull();
    expect(el.querySelector('[role="alert"]')).toBeNull();
  });

  it('announces one message of the page, as a single text', async () => {
    host.error.set('Already used.');
    await fixture.whenStable();

    for (const id of ['name', 'year', 'period', 'days']) {
      expect(box(id)!.getAttribute('role'), id).toBe('alert');
      expect(box(id)!.textContent!.trim(), id).toBe('Already used.');
      expect(box(id)!.querySelector('ul'), id).toBeNull();
    }
    const input = el.querySelector('#name')!;
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('name-error');
  });

  it('lists several messages in one box, which describes the control', async () => {
    host.error.set(['Too short.', 'Already used.']);
    await fixture.whenStable();

    for (const id of ['name', 'year', 'period', 'days']) {
      expect(items(id), id).toEqual(['Too short.', 'Already used.']);
      expect(el.querySelectorAll(`#${id}-error`), id).toHaveLength(1);
    }
    expect(el.querySelector('#name')!.getAttribute('aria-describedby')).toBe('name-error');
    expect(el.querySelector('fmc-field-frame')!.classList).toContain('fmc-field-invalid');
  });

  it('takes an empty list as no error', async () => {
    host.error.set([]);
    await fixture.whenStable();

    expect(el.querySelector('.fmc-field-error')).toBeNull();
    expect(el.querySelector('#name')!.getAttribute('aria-invalid')).toBeNull();
    expect(el.querySelector('#name')!.getAttribute('aria-describedby')).toBeNull();
    expect(el.querySelector('.fmc-field-invalid')).toBeNull();
  });

  it('replaces its own silent error with a new element for the message of the page', async () => {
    host.name.markAsTouched();
    await fixture.whenStable();
    const own = box('name');

    host.error.set('Refused by the server.');
    await fixture.whenStable();

    expect(box('name')).not.toBe(own);
    expect(box('name')!.getAttribute('role')).toBe('alert');
  });
});
