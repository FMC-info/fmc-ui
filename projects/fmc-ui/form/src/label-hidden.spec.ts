import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { FmcNumberField } from './number-field';
import { FmcTextField } from './text-field';

@Component({
  imports: [FormsModule, FmcTextField, FmcNumberField],
  template: `
    <fmc-text-field fieldId="row-1-desc" label="Descrizione" labelHidden [(ngModel)]="text" />
    <fmc-number-field fieldId="row-1-qty" label="Quantità" [(ngModel)]="qty" />
  `,
})
class Host {
  text = '';
  qty = 1;
}

// Campi nelle righe di una tabella: il titolo sta in colonna, l'etichetta resta ai lettori di schermo.
describe('labelHidden', () => {
  it('keeps the label tied to the control but hides it from view only', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const hidden = host.querySelector('label[for="row-1-desc"]')!;
    expect(hidden.textContent?.trim()).toBe('Descrizione');
    expect(hidden.classList).toContain('fmc-field-label-hidden');
    expect(host.querySelector('#row-1-desc')).not.toBeNull();
    const shown = host.querySelector('label[for="row-1-qty"]')!;
    expect(shown.classList).not.toContain('fmc-field-label-hidden');
  });
});
