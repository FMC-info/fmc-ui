import { Component, signal, ChangeDetectionStrategy } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { chooseOption, optionLabels } from '@fmc/ui/testing';
import { FmcSelectField, type FmcOption } from './select-field';

const OPTIONS: FmcOption<number>[] = [
  { value: 1, label: 'Alpha' },
  { value: 2, label: 'Beta' },
  { value: 3, label: 'Gamma' },
];

// Le tre forme della voce vuota: senza default, con default facoltativo, con default obbligatorio
@Component({
  imports: [ReactiveFormsModule, FmcSelectField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-select-field fieldId="none" label="None" [options]="options" [formControl]="none" />
    <fmc-select-field
      fieldId="optional"
      label="Optional"
      [options]="options"
      [defaultValue]="2"
      [formControl]="optional"
    />
    <fmc-select-field
      fieldId="required"
      label="Required"
      required
      [options]="options"
      [defaultValue]="defaultValue()"
      [formControl]="mandatory"
    />
  `,
})
class Host {
  readonly options = OPTIONS;
  readonly defaultValue = signal<number | null>(3);
  readonly none = new FormControl<number | null>(null);
  readonly optional = new FormControl<number | null>(2);
  readonly mandatory = new FormControl<number | null>(3);
}

describe('fmc-select-field with and without a default', () => {
  let fixture: ComponentFixture<Host>;
  let el: HTMLElement;
  const select = (id: string) => el.querySelector<HTMLElement>(`#${id}`)!;
  const labels = (id: string) => optionLabels(select(id));
  // The chosen row, by its position in the list
  const selectedIndex = (id: string) => {
    select(id).click();
    TestBed.tick();
    const rows = [...select(id).parentElement!.querySelectorAll('[role="option"]')];
    const index = rows.findIndex((o) => o.getAttribute('aria-selected') === 'true');
    select(id).click();
    TestBed.tick();
    return index;
  };
  const pick = (id: string, label: string) => chooseOption(select(id), label);

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('starts with «Select…» on top when there is no default', () => {
    expect(labels('none')).toEqual(['Select…', 'Alpha', 'Beta', 'Gamma']);
    expect(selectedIndex('none')).toBe(0);
  });

  it('puts the default on top and «—» at the bottom of an optional field, which empties it', () => {
    expect(labels('optional')).toEqual(['Beta', 'Alpha', 'Gamma', '—']);
    expect(selectedIndex('optional')).toBe(0);
    pick('optional', '—');
    expect(fixture.componentInstance.optional.value).toBeNull();
    pick('optional', 'Gamma');
    expect(fixture.componentInstance.optional.value).toBe(3);
  });

  it('has no empty entry at all for a required field with a default', async () => {
    expect(labels('required')).toEqual(['Gamma', 'Alpha', 'Beta']);
    fixture.componentInstance.mandatory.setValue(1);
    await fixture.whenStable();
    expect(selectedIndex('required')).toBe(1);
  });

  it('shows «Select…» on top when the form has no value yet, even with a default', async () => {
    fixture.componentInstance.mandatory.setValue(null);
    await fixture.whenStable();
    expect(labels('required')).toEqual(['Select…', 'Gamma', 'Alpha', 'Beta']);
    expect(selectedIndex('required')).toBe(0);
    pick('required', 'Gamma');
    await fixture.whenStable();
    expect(fixture.componentInstance.mandatory.value).toBe(3);
    expect(labels('required')).toEqual(['Gamma', 'Alpha', 'Beta']);
  });

  it('falls back to «Select…» when the default is not among the options', async () => {
    fixture.componentInstance.defaultValue.set(99);
    await fixture.whenStable();
    expect(labels('required')).toEqual(['Select…', 'Alpha', 'Beta', 'Gamma']);
  });
});
