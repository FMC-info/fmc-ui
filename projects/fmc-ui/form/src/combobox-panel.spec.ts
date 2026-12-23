/// <reference types="node" />
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { stubPopover } from '@fmc/ui/testing';
import { readFileSync } from 'node:fs';
import { of } from 'rxjs';
import { FMC_ADDRESS_DEBOUNCE_MS, FmcAddressField } from './address-field';
import { FmcAutocompleteField } from './autocomplete-field';

// U39: the lists of the search fields are floating panels, never cut by a window or a container.

@Component({
  imports: [ReactiveFormsModule, FmcAutocompleteField, FmcAddressField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-autocomplete-field fieldId="who" label="Who" [options]="options" [formControl]="who" />
    <fmc-address-field fieldId="street" label="Street" [suggest]="suggest" [formControl]="street" />
  `,
})
class Host {
  readonly options = [{ value: 1, label: 'One' }];
  readonly suggest = () =>
    of([
      {
        label: 'Via Roma 10, 22100 Como',
        street: 'Via Roma',
        street_number: '10',
        city: 'Como',
        postal_code: '22100',
        province_name: 'Como',
      },
    ]);
  readonly who = new FormControl<number | null>(null);
  readonly street = new FormControl<string | null>(null);
}

describe('the lists of the search fields are floating panels (U39)', () => {
  async function setup() {
    const fixture = TestBed.createComponent(Host);
    const el = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
    };
    await settle();
    const input = (id: string) => el.querySelector<HTMLInputElement>(`#${id}`)!;
    const panel = () => el.querySelector<HTMLElement>('.fmc-combobox-popup');
    return { el, settle, input, panel };
  }

  it('puts the autocomplete list in the top layer, beside its field', async () => {
    const { settle, input, panel } = await setup();
    input('who').click();
    await settle();
    expect(panel()!.classList).toContain('fmc-floating-panel');
    expect(panel()!.classList).toContain('fmc-floating');
    expect(panel()!.getAttribute('popover')).toBe('manual');
    expect(panel()!.closest('.fmc-combobox')).toBe(input('who').closest('.fmc-combobox'));
    // The panel scrolls: Chrome would make it a stop of the Tab key
    expect(panel()!.getAttribute('tabindex')).toBe('-1');
    // As wide as the field (in jsdom the field measures 0)
    expect(panel()!.style.width).toBe('0px');
  });

  it('does the same for the suggestions of an address', async () => {
    const { settle, input, panel } = await setup();
    input('street').value = 'Via Rom';
    input('street').dispatchEvent(new Event('input'));
    await new Promise((resolve) => setTimeout(resolve, FMC_ADDRESS_DEBOUNCE_MS + 50));
    await settle();
    expect(panel()!.getAttribute('popover')).toBe('manual');
    expect(panel()!.querySelectorAll('[role="option"]')).toHaveLength(1);
  });

  it('keeps the list under the field where the Popover API is missing', async () => {
    const remove = stubPopover();
    remove();
    try {
      const { settle, input, panel } = await setup();
      input('who').click();
      await settle();
      expect(panel()!.classList).toContain('fmc-floating-fallback');
      expect(panel()!.style.width).toBe('100%');
    } finally {
      stubPopover();
    }
  });

  it('has rows of 44 px on every screen, which wrap', () => {
    const css = readFileSync('projects/fmc-ui/styles/form.css', 'utf8');
    const option = css.match(/:where\(\.fmc-combobox-option\)\s*\{[^}]*\}/)![0];
    expect(option).toContain('min-height: 2.75rem');
    expect(option).toContain('overflow-wrap: anywhere');
    expect(option).not.toMatch(/nowrap|ellipsis/);
  });
});
