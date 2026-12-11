import { Component, ChangeDetectionStrategy } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { FmcSelectField } from './select-field';

@Component({
  imports: [FormsModule, FmcSelectField],
  changeDetection: ChangeDetectionStrategy.Eager,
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

  it('selects nothing when the value is not among the options', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.year = 1999;
    fixture.detectChanges();
    await fixture.whenStable();
    const select = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>(
      '#year',
    )!;
    expect(select.selectedIndex).toBe(-1);
  });
});

@Component({
  imports: [FormsModule, FmcSelectField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-select-field
      fieldId="kind"
      label="Tipo"
      emptyLabel="Tutti"
      [options]="kinds"
      [(ngModel)]="kind"
    />
  `,
})
class DefaultHost {
  kinds = [
    { value: 'a', label: 'A' },
    { value: 'b', label: 'B' },
  ];
  kind: string | null = 'b';
}

describe('FmcSelectField default empty entry', () => {
  it('keeps the empty entry first and shifts the DOM index by one', async () => {
    const fixture = TestBed.createComponent(DefaultHost);
    fixture.detectChanges();
    await fixture.whenStable();
    const select = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>(
      '#kind',
    )!;
    expect([...select.options].map((o) => o.textContent?.trim())).toEqual(['Tutti', 'A', 'B']);
    expect(select.selectedIndex).toBe(2);
    select.value = '';
    select.dispatchEvent(new Event('change'));
    expect(fixture.componentInstance.kind).toBeNull();
  });
});
