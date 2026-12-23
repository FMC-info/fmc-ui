import { Component, ChangeDetectionStrategy } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { chooseOption, optionLabels } from '@fmc/ui/testing';
import { FmcSelectField } from './select-field';

/** The position of the chosen row in the open list, -1 = none; the list is closed again. */
function selectedIndex(field: HTMLElement): number {
  field.click();
  TestBed.tick();
  const rows = [...field.parentElement!.querySelectorAll('[role="option"]')];
  const index = rows.findIndex((o) => o.getAttribute('aria-selected') === 'true');
  field.click();
  TestBed.tick();
  return index;
}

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

// Select con un valore sempre presente: niente voce vuota, la posizione è quella dell'opzione.
describe('FmcSelectField allowEmpty', () => {
  it('drops the empty entry and keeps the value in step with the DOM', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    await fixture.whenStable();
    const select = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('#year')!;
    expect(optionLabels(select)).toEqual(['2026', '2025']);
    expect(selectedIndex(select)).toBe(1);

    chooseOption(select, '2026');
    expect(fixture.componentInstance.year).toBe(2026);
  });

  it('selects nothing when the value is not among the options', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.year = 1999;
    fixture.detectChanges();
    await fixture.whenStable();
    const select = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('#year')!;
    expect(select.textContent!.trim()).toBe('');
    expect(selectedIndex(select)).toBe(-1);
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
  it('keeps the empty entry first and shifts the position by one', async () => {
    const fixture = TestBed.createComponent(DefaultHost);
    fixture.detectChanges();
    await fixture.whenStable();
    const select = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('#kind')!;
    expect(optionLabels(select)).toEqual(['Tutti', 'A', 'B']);
    expect(selectedIndex(select)).toBe(2);
    chooseOption(select, 'Tutti');
    expect(fixture.componentInstance.kind).toBeNull();
  });
});
