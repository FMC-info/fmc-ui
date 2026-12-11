import { Component, ChangeDetectionStrategy } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FmcDateField } from './date-field';
import { FmcFileField } from './file-field';
import { FmcNumberField } from './number-field';
import { FmcPasswordField } from './password-field';
import { FmcSelectField } from './select-field';
import { FmcTextField } from './text-field';
import { FmcTextareaField } from './textarea-field';
import { FmcTimeField } from './time-field';

// Tutti i campi con l'etichetta sopra: le caselle e i gruppi non hanno labelHidden (README)
const FIELDS = [
  ['text', 'Testo'],
  ['number', 'Numero'],
  ['select', 'Scelta'],
  ['date', 'Data'],
  ['textarea', 'Note'],
  ['time', 'Ora'],
  ['password', 'Password'],
  ['file', 'File'],
];

@Component({
  imports: [
    FmcTextField,
    FmcNumberField,
    FmcSelectField,
    FmcDateField,
    FmcTextareaField,
    FmcTimeField,
    FmcPasswordField,
    FmcFileField,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-text-field fieldId="f-text" label="Testo" labelHidden />
    <fmc-number-field fieldId="f-number" label="Numero" labelHidden />
    <fmc-select-field fieldId="f-select" label="Scelta" [options]="[]" labelHidden />
    <fmc-date-field fieldId="f-date" label="Data" labelHidden />
    <fmc-textarea-field fieldId="f-textarea" label="Note" labelHidden />
    <fmc-time-field fieldId="f-time" label="Ora" labelHidden />
    <fmc-password-field fieldId="f-password" label="Password" labelHidden />
    <fmc-file-field fieldId="f-file" label="File" labelHidden />
    <fmc-text-field fieldId="f-shown" label="Visibile" />
  `,
})
class Host {}

// Campi nelle righe di una tabella: il titolo sta in colonna, l'etichetta resta ai lettori di schermo.
describe('labelHidden', () => {
  it.each(FIELDS)(
    'keeps the label of the %s field tied to the control, hidden from view only',
    (type, text) => {
      const fixture = TestBed.createComponent(Host);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      const label = host.querySelector(`label[for="f-${type}"]`)!;
      expect(label.textContent?.trim()).toBe(text);
      expect(label.classList).toContain('fmc-field-label-hidden');
      expect(host.querySelector(`#f-${type}`)).not.toBeNull();
    },
  );

  it('leaves the label visible without the input', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const shown = (fixture.nativeElement as HTMLElement).querySelector('label[for="f-shown"]')!;
    expect(shown.classList).not.toContain('fmc-field-label-hidden');
  });
});
