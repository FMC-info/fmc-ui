import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { FmcSelectField } from './select-field';

@Component({
  imports: [FormsModule, FmcSelectField],
  template: `
    <fmc-select-field
      fieldId="year"
      label="Anno"
      allowEmpty="false"
      [options]="years"
      [(ngModel)]="year"
    />
  `,
})
class Host {
  years = [
    { value: 2026, label: '2026' },
    { value: 2025, label: '2025' },
  ];
  year = 2025;
}

// Select con un valore sempre presente: niente voce vuota, l'indice del DOM è quello dell'opzione.
describe('FmcSelectField allowEmpty', () => {
  it('drops the empty entry and keeps the value in step with the DOM', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    await fixture.whenStable();
    const select = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>(
      '#year',
    )!;
    expect([...select.options].map((o) => o.textContent?.trim())).toEqual(['2026', '2025']);
    expect(select.selectedIndex).toBe(1);

    select.value = '0';
    select.dispatchEvent(new Event('change'));
    expect(fixture.componentInstance.year).toBe(2026);
  });
});
