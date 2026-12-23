import { Component, signal, ChangeDetectionStrategy } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { chooseOption, optionLabels, setDateField } from '@fmc/ui/testing';
import { FmcCheckboxField } from './checkbox-field';
import { FmcDateField } from './date-field';
import { FmcNumberField } from './number-field';
import { FmcSelectField, type FmcOption } from './select-field';
import { FmcTextField } from './text-field';
import { FmcTextareaField } from './textarea-field';

@Component({
  imports: [
    ReactiveFormsModule,
    FmcTextField,
    FmcTextareaField,
    FmcNumberField,
    FmcDateField,
    FmcSelectField,
    FmcCheckboxField,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <form [formGroup]="form">
      <fmc-text-field
        fieldId="email"
        label="Email"
        type="email"
        required
        help="Ti rispondiamo qui"
        [error]="emailError()"
        formControlName="email"
      />
      <fmc-textarea-field
        fieldId="notes"
        label="Note"
        [maxlength]="10"
        [error]="notesError()"
        formControlName="notes"
      />
      <fmc-number-field fieldId="hours" label="Ore" formControlName="hours" />
      <fmc-date-field fieldId="day" label="Giorno" formControlName="day" />
      <fmc-date-field fieldId="at" label="Quando" withTime formControlName="at" />
      <fmc-select-field
        fieldId="kind"
        label="Tipo"
        emptyLabel="Seleziona"
        [options]="options"
        [readonly]="readonlyChoices()"
        formControlName="kind"
      />
      <fmc-select-field
        fieldId="late"
        label="Dopo"
        [options]="lateOptions()"
        formControlName="late"
      />
      <fmc-checkbox-field
        fieldId="ok"
        label="Accetto"
        required
        [readonly]="readonlyChoices()"
        formControlName="ok"
      />
      <fmc-text-field fieldId="code" label="Codice" readonly formControlName="code" />
    </form>
  `,
})
class Host {
  readonly emailError = signal<string | null>(null);
  readonly notesError = signal<string | null>(null);
  readonly readonlyChoices = signal(false);
  readonly lateOptions = signal<FmcOption<string>[]>([]);
  readonly options: FmcOption<number>[] = [
    { value: 1, label: 'Uno' },
    { value: 2, label: 'Due' },
  ];
  readonly form = new FormGroup({
    email: new FormControl<string | null>('a@b.it'),
    notes: new FormControl<string | null>(null),
    hours: new FormControl<number | null>(null),
    day: new FormControl<string | null>(null),
    at: new FormControl<string | null>(null),
    kind: new FormControl<number | null>(2),
    late: new FormControl<string | null>('b'),
    ok: new FormControl<boolean | null>(false),
    code: new FormControl<string | null>('X1'),
  });
}

function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const el: HTMLElement = fixture.nativeElement;
  const q = <T extends Element>(selector: string) => el.querySelector(selector) as T;
  return { fixture, host: fixture.componentInstance, el, q };
}

function type(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

describe('@fmc/ui/form fields', () => {
  it('links label, help and required state to the control', () => {
    const { q } = setup();
    const input = q<HTMLInputElement>('#email');
    expect(q<HTMLLabelElement>('label[for="email"]').textContent).toContain('Email');
    expect(input.type).toBe('email');
    expect(input.getAttribute('aria-required')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('email-help');
    expect(q('#email-help').textContent).toContain('Ti rispondiamo qui');
    // l'asterisco si vede ma non si legge due volte
    expect(q('label[for="email"] .fmc-field-required').getAttribute('aria-hidden')).toBe('true');
    expect(q<HTMLInputElement>('#notes').hasAttribute('aria-required')).toBe(false);
  });

  it('shows the error with aria-invalid and aria-describedby', () => {
    const { fixture, host, q } = setup();
    host.emailError.set('Email non valida');
    fixture.detectChanges();
    const input = q<HTMLInputElement>('#email');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('email-help email-error');
    expect(q('#email-error').textContent).toContain('Email non valida');
    expect(q('#email-error i').getAttribute('aria-hidden')).toBe('true');
  });

  it('writes form values into the controls and reads them back', () => {
    const { fixture, host, q } = setup();
    expect(q<HTMLInputElement>('#email').value).toBe('a@b.it');
    type(q<HTMLInputElement>('#email'), 'x@y.it');
    type(q<HTMLTextAreaElement>('#notes'), 'ciao');
    fixture.detectChanges();
    expect(host.form.value.email).toBe('x@y.it');
    expect(host.form.value.notes).toBe('ciao');
    expect(q('.fmc-field-counter').textContent?.trim()).toBe('4/10');
  });

  it('emits numbers, not strings, and null when empty', () => {
    const { host, q } = setup();
    const input = q<HTMLInputElement>('#hours');
    expect(input.getAttribute('step')).toBe('any');
    type(input, '1.5');
    expect(host.form.value.hours).toBe(1.5);
    type(input, '');
    expect(host.form.value.hours).toBeNull();
  });

  it('uses a date text, also with the time, and emits null when cleared', () => {
    const { host, q } = setup();
    expect(q<HTMLInputElement>('#day').classList).toContain('fmc-date-input');
    expect(q<HTMLInputElement>('#at').classList).toContain('fmc-date-input');
    expect(q<HTMLInputElement>('#at').type).toBe('text');
    setDateField(q('#day'), '2026-12-08');
    expect(host.form.value.day).toBe('2026-12-08');
    setDateField(q('#day'), null);
    expect(host.form.value.day).toBeNull();
  });

  it('keeps the option type in the select and null for the empty entry', () => {
    const { fixture, host, q } = setup();
    const select = q<HTMLButtonElement>('#kind');
    expect(optionLabels(select)[0]).toBe('Seleziona');
    expect(select.textContent!.trim()).toBe('Due');
    chooseOption(select, 'Uno');
    expect(host.form.value.kind).toBe(1);
    chooseOption(select, 'Seleziona');
    expect(host.form.value.kind).toBeNull();
    host.form.controls.kind.setValue(1);
    fixture.detectChanges();
    expect(select.textContent!.trim()).toBe('Uno');
  });

  it('puts the checkbox label after the box and reads checked', () => {
    const { host, q } = setup();
    const box = q<HTMLInputElement>('#ok');
    expect(box.closest('.fmc-field-check')?.lastElementChild?.tagName).toBe('LABEL');
    box.click();
    expect(host.form.value.ok).toBe(true);
  });

  it('follows the form disabled state and the readonly input', () => {
    const { fixture, host, q } = setup();
    expect(q<HTMLInputElement>('#code').readOnly).toBe(true);
    host.form.controls.email.disable();
    fixture.detectChanges();
    expect(q<HTMLInputElement>('#email').disabled).toBe(true);
  });

  it('rewrites the control on reset even with an unchanged value', () => {
    const { fixture, host, q } = setup();
    host.form.controls.notes.setValue(null);
    type(q<HTMLTextAreaElement>('#notes'), 'bozza');
    host.form.controls.notes.reset(null);
    fixture.detectChanges();
    expect(q<HTMLTextAreaElement>('#notes').value).toBe('');
  });

  it('rewrites select and checkbox on reset after a user change', () => {
    const { fixture, host, q } = setup();
    const select = q<HTMLButtonElement>('#kind');
    chooseOption(select, 'Uno');
    q<HTMLInputElement>('#ok').click();
    host.form.reset({ kind: 2, ok: false });
    fixture.detectChanges();
    expect(select.textContent!.trim()).toBe('Due');
    expect(q<HTMLInputElement>('#ok').checked).toBe(false);
  });

  it('does not rewrite a number while it is not yet valid', () => {
    const { fixture, host, q } = setup();
    const input = q<HTMLInputElement>('#hours');
    type(input, '2');
    fixture.detectChanges();
    // "2." a metà: il browser dà NaN, il form riceve null ma il testo resta quello digitato
    Object.defineProperty(input, 'valueAsNumber', { configurable: true, get: () => NaN });
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(host.form.value.hours).toBeNull();
    expect(input.value).toBe('2');
  });

  it('rewrites number, date and text on reset with an unchanged value', () => {
    const { fixture, host, q } = setup();
    type(q<HTMLInputElement>('#hours'), '4');
    setDateField(q('#day'), '2026-01-02');
    type(q<HTMLInputElement>('#email'), 'z@z.it');
    host.form.patchValue({ hours: null, day: null, email: 'a@b.it' });
    fixture.detectChanges();
    expect(q<HTMLInputElement>('#hours').value).toBe('');
    expect(q<HTMLInputElement>('#day').value).toBe('');
    expect(q<HTMLInputElement>('#email').value).toBe('a@b.it');
  });

  it('needs requiredTrue to make an unchecked required box invalid', () => {
    const { host } = setup();
    host.form.controls.ok.setValidators(Validators.requiredTrue);
    host.form.controls.ok.updateValueAndValidity();
    expect(host.form.controls.ok.invalid).toBe(true);
  });

  it('blocks clicks on a readonly checkbox and disables a readonly select', () => {
    const { fixture, host, q } = setup();
    host.readonlyChoices.set(true);
    fixture.detectChanges();
    q<HTMLInputElement>('#ok').click();
    expect(host.form.value.ok).toBe(false);
    expect(q<HTMLButtonElement>('#kind').disabled).toBe(true);
    expect(q<HTMLButtonElement>('#kind').getAttribute('aria-readonly')).toBe('true');
  });

  it('follows the form disabled state on select and checkbox', () => {
    const { fixture, host, q } = setup();
    host.form.controls.kind.disable();
    host.form.controls.ok.disable();
    fixture.detectChanges();
    expect(q<HTMLButtonElement>('#kind').disabled).toBe(true);
    expect(q<HTMLInputElement>('#ok').disabled).toBe(true);
  });

  it('marks the control as touched on blur', () => {
    const { host, q } = setup();
    q<HTMLInputElement>('#hours').dispatchEvent(new Event('blur'));
    expect(host.form.controls.hours.touched).toBe(true);
  });

  it('describes the control with the error alone when there is no help', () => {
    const { fixture, host, q } = setup();
    host.notesError.set('Troppo lungo');
    fixture.detectChanges();
    expect(q('#notes').getAttribute('aria-describedby')).toBe('notes-error');
  });

  it('selects the written value when the options arrive later', () => {
    const { fixture, host, q } = setup();
    host.lateOptions.set([
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' },
    ]);
    fixture.detectChanges();
    expect(q<HTMLButtonElement>('#late').textContent!.trim()).toBe('B');
  });
});

@Component({
  imports: [ReactiveFormsModule, FmcCheckboxField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <ng-template #privacy>Ho letto la <a href="/privacy">privacy</a></ng-template>
    <fmc-checkbox-field
      fieldId="consent"
      label="Ho letto la privacy"
      required
      [labelTemplate]="privacy"
      [formControl]="consent"
    />
  `,
})
class ConsentHost {
  readonly consent = new FormControl(false, Validators.requiredTrue);
}

describe('fmc-checkbox-field with a label template', () => {
  it('shows the template in the label, keeps the asterisk and does not tick on the link', () => {
    const fixture = TestBed.createComponent(ConsentHost);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const label = el.querySelector('label[for="consent"]') as HTMLLabelElement;
    const link = label.querySelector('a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/privacy');
    expect(label.querySelector('.fmc-field-required')).not.toBeNull();
    link.addEventListener('click', (event) => event.preventDefault());
    link.click();
    expect(fixture.componentInstance.consent.value).toBe(false);
  });
});
