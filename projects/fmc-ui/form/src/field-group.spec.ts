import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FmcFieldGroup } from './field-group';

@Component({
  imports: [FmcFieldGroup],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-field-group label="Contacts">
      <div class="grid"><input id="a" /><input id="b" /></div>
    </fmc-field-group>
  `,
})
class Host {}

describe('fmc-field-group', () => {
  it('is a fieldset named by its legend, with the content projected as it is', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const set = el.querySelector('fieldset.fmc-field-group')!;
    expect(set.querySelector('legend')!.textContent!.trim()).toBe('Contacts');
    // Il contenuto è figlio diretto del fieldset: nessun contenitore in mezzo che cambi la griglia
    expect(set.querySelector(':scope > .grid > #a')).not.toBeNull();
    expect(set.children).toHaveLength(2);
  });
});
