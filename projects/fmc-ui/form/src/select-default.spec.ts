import { Component, signal, ChangeDetectionStrategy } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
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
  const select = (id: string) => el.querySelector<HTMLSelectElement>(`#${id}`)!;
  const labels = (id: string) => [...select(id).options].map((o) => o.textContent!.trim());
  const pick = (id: string, label: string) => {
    const s = select(id);
    s.value = [...s.options].find((o) => o.textContent!.trim() === label)!.value;
    s.dispatchEvent(new Event('change'));
  };

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('starts with «Select…» on top when there is no default', () => {
    expect(labels('none')).toEqual(['Select…', 'Alpha', 'Beta', 'Gamma']);
    expect(select('none').selectedIndex).toBe(0);
  });

  it('puts the default on top and «—» at the bottom of an optional field, which empties it', () => {
    expect(labels('optional')).toEqual(['Beta', 'Alpha', 'Gamma', '—']);
    expect(select('optional').selectedIndex).toBe(0);
    pick('optional', '—');
    expect(fixture.componentInstance.optional.value).toBeNull();
    pick('optional', 'Gamma');
    expect(fixture.componentInstance.optional.value).toBe(3);
  });

  it('has no empty entry at all for a required field with a default', async () => {
    expect(labels('required')).toEqual(['Gamma', 'Alpha', 'Beta']);
    fixture.componentInstance.mandatory.setValue(1);
    await fixture.whenStable();
    expect(select('required').selectedIndex).toBe(1);
  });

  it('shows «Select…» on top when the form has no value yet, even with a default', async () => {
    fixture.componentInstance.mandatory.setValue(null);
    await fixture.whenStable();
    expect(labels('required')).toEqual(['Select…', 'Gamma', 'Alpha', 'Beta']);
    expect(select('required').selectedIndex).toBe(0);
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
