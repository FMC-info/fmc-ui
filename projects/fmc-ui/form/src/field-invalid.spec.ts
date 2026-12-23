import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { of } from 'rxjs';
import { FmcAddressField } from './address-field';
import { FmcAutocompleteField } from './autocomplete-field';
import { FmcCheckboxField } from './checkbox-field';
import { FmcCheckboxGroupField } from './checkbox-group-field';
import { FmcDateField } from './date-field';
import { FmcFileField } from './file-field';
import { FmcNumberField } from './number-field';
import { FmcPasswordField } from './password-field';
import { FmcSelectField, type FmcOption } from './select-field';
import { FmcTextField } from './text-field';
import { FmcTextareaField } from './textarea-field';
import { FmcTimeField } from './time-field';

// U34: the frame says it is in error with `fmc-field-invalid`, the hook of the 2 px border and of
// the coloured label. One control per type of field, all required.
@Component({
  imports: [
    ReactiveFormsModule,
    FmcAddressField,
    FmcAutocompleteField,
    FmcCheckboxField,
    FmcCheckboxGroupField,
    FmcDateField,
    FmcFileField,
    FmcNumberField,
    FmcPasswordField,
    FmcSelectField,
    FmcTextField,
    FmcTextareaField,
    FmcTimeField,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <form [formGroup]="form">
      <fmc-text-field id="text" label="Text" [error]="serverError()" formControlName="text" />
      <fmc-textarea-field id="textarea" label="Textarea" formControlName="textarea" />
      <fmc-password-field id="password" label="Password" formControlName="password" />
      <fmc-number-field id="number" label="Number" formControlName="number" />
      <fmc-date-field id="date" label="Date" formControlName="date" />
      <fmc-date-field id="yearMonth" label="Month" mode="year-month" formControlName="yearMonth" />
      <fmc-time-field id="time" label="Time" formControlName="time" />
      <fmc-select-field id="select" label="Select" [options]="options" formControlName="select" />
      <fmc-autocomplete-field
        id="autocomplete"
        label="Autocomplete"
        [options]="options"
        formControlName="autocomplete"
      />
      <fmc-address-field
        id="address"
        label="Address"
        [suggest]="suggest"
        formControlName="address"
      />
      <fmc-checkbox-field id="checkbox" label="Checkbox" formControlName="checkbox" />
      <fmc-checkbox-group-field
        id="group"
        label="Group"
        [options]="options"
        formControlName="group"
      />
      <fmc-file-field id="file" label="File" formControlName="file" />
    </form>
  `,
})
class Host {
  readonly serverError = signal<string | null>(null);
  readonly options: FmcOption<number>[] = [{ value: 1, label: 'One' }];
  readonly suggest = () => of([]);
  readonly form = new FormGroup({
    text: new FormControl('', Validators.required),
    textarea: new FormControl('', Validators.required),
    password: new FormControl('', Validators.required),
    number: new FormControl<number | null>(null, Validators.required),
    date: new FormControl<string | null>(null, Validators.required),
    yearMonth: new FormControl<string | null>(null, Validators.required),
    time: new FormControl<string | null>(null, Validators.required),
    select: new FormControl<number | null>(null, Validators.required),
    autocomplete: new FormControl<number | null>(null, Validators.required),
    address: new FormControl('', Validators.required),
    checkbox: new FormControl(false, Validators.requiredTrue),
    group: new FormControl<number[]>([], Validators.required),
    file: new FormControl<File | null>(null, Validators.required),
  });
}

const VALID = {
  text: 'a',
  textarea: 'a',
  password: 'a',
  number: 1,
  date: '2026-01-31',
  yearMonth: '2026-01',
  time: '10:00',
  select: 1,
  autocomplete: 1,
  address: 'a',
  checkbox: true,
  group: [1],
  file: new File(['a'], 'a.txt'),
};
const FIELDS = Object.keys(VALID);

describe('U34: fmc-field-invalid', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const field = (id: string) => el.querySelector<HTMLElement>(`[id="${id}"]`)!;
  // The class is on the frame (inside the field) or on the field itself, when it has no frame
  const inError = () =>
    FIELDS.filter(
      (id) =>
        field(id).matches('.fmc-field-invalid') || !!field(id).querySelector('.fmc-field-invalid'),
    );

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    await settle();
  });

  it('is on no field before the field is touched, even if the control is invalid', () => {
    expect(host.form.invalid).toBe(true);
    expect(inError()).toEqual([]);
  });

  it('is on every type of field once it shows an error', async () => {
    host.form.markAllAsTouched();
    await settle();
    expect(inError()).toEqual(FIELDS);
  });

  it('goes away when the error goes away', async () => {
    host.form.markAllAsTouched();
    await settle();
    host.form.setValue(VALID);
    await settle();
    expect(inError()).toEqual([]);
  });

  it('follows the error given by the project, on an untouched field too', async () => {
    host.serverError.set('Already used.');
    await settle();
    expect(inError()).toEqual(['text']);
    host.serverError.set(null);
    await settle();
    expect(inError()).toEqual([]);
  });
});
