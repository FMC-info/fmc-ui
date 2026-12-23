import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { FmcFormDialog } from '@fmc/ui/dialog';
import { FmcAutocompleteField, FmcSelectField } from '@fmc/ui/form';
import { chooseOption, optionLabels } from './choose-option';

@Component({
  imports: [ReactiveFormsModule, FmcFormDialog, FmcSelectField, FmcAutocompleteField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fmc-form-dialog [visible]="true" header="Edit" (cancelled)="cancelled = cancelled + 1">
      <fmc-select-field
        class="kind"
        fieldId="kind"
        label="Kind"
        [options]="options()"
        [formControl]="kind"
      />
      <fmc-autocomplete-field
        class="who"
        fieldId="who"
        label="Who"
        [maxRows]="2"
        [options]="people"
        [formControl]="who"
      />
    </fmc-form-dialog>
  `,
})
class Host {
  readonly options = signal([
    { value: 1, label: 'Red' },
    { value: 2, label: 'Green', disabled: true },
    { value: 3, label: 'Blue' },
  ]);
  readonly people = [
    { value: 'a', label: 'Anna' },
    { value: 'b', label: 'Bruno' },
    { value: 'c', label: 'Carla' },
  ];
  readonly kind = new FormControl<number | null>(null);
  readonly who = new FormControl<string | null>(null);
  cancelled = 0;
}

describe('@fmc/ui/testing: chooseOption and optionLabels', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;
  const q = <E extends Element = HTMLElement>(selector: string) => el.querySelector<E>(selector)!;

  // No detectChanges here: the helpers draw what they need
  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('reads the texts of the options and leaves the list closed', () => {
    expect(optionLabels(q('.kind'))).toEqual(['Select…', 'Red', 'Green', 'Blue']);
    expect(el.querySelector('[role="listbox"]')).toBeNull();
    expect(host.cancelled).toBe(0);
  });

  it('chooses by text, from the field, from its combobox or from a selector', () => {
    chooseOption(q('.kind'), 'Blue');
    expect(host.kind.value).toBe(3);
    expect(q('#kind').textContent!.trim()).toBe('Blue');
    expect(el.querySelector('[role="listbox"]')).toBeNull();
    chooseOption(q('#kind'), /^Re/);
    expect(host.kind.value).toBe(1);
    chooseOption('.kind', 'Select…');
    expect(host.kind.value).toBeNull();
  });

  it('sees options set just before, with no wait', () => {
    host.options.set([{ value: 9, label: 'Black' }]);
    chooseOption('.kind', 'Black');
    expect(host.kind.value).toBe(9);
  });

  it('works on an autocomplete field, also beyond the rows it shows', () => {
    chooseOption('.who', 'Bruno');
    expect(host.who.value).toBe('b');
    chooseOption('.who', 'Carla');
    expect(host.who.value).toBe('c');
    expect(q<HTMLInputElement>('#who').value).toBe('Carla');
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('says why it cannot choose, and leaves the list closed', () => {
    expect(() => chooseOption('.kind', 'Yellow')).toThrowError(/Yellow.*Red.*Blue/s);
    expect(() => chooseOption('.kind', 'Green')).toThrowError(/disabled/);
    expect(() => chooseOption('.nothing', 'Red')).toThrowError(/nothing/);
    expect(() => chooseOption(el, 'Red')).toThrowError(/2 comboboxes/);
    expect(el.querySelector('[role="listbox"]')).toBeNull();
    expect(host.cancelled).toBe(0);
    host.kind.disable();
    expect(() => chooseOption('.kind', 'Red')).toThrowError(/disabled or read-only/);
  });
});
