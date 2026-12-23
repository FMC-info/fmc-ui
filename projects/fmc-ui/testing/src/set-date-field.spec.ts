import { ChangeDetectionStrategy, Component, LOCALE_ID } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { FmcDateField } from '@fmc/ui/form';
import { setDateField } from './set-date-field';

@Component({
  imports: [ReactiveFormsModule, FmcDateField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="both">
      <fmc-date-field class="from" fieldId="from" label="From" [formControl]="from" />
      <fmc-date-field class="to" fieldId="to" label="To" [formControl]="to" />
    </div>
    <fmc-date-field class="at" label="At" withTime [formControl]="at" />
  `,
})
class Host {
  readonly from = new FormControl<string | null>(null);
  readonly to = new FormControl<string | null>(null);
  readonly at = new FormControl<string | null>(null);
}

describe('@fmc/ui/testing: setDateField', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;
  const q = <E extends Element = HTMLElement>(selector: string) => el.querySelector<E>(selector)!;

  // No detectChanges here: the helper draws what it needs
  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'it' }] });
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('writes an ISO date and the field shows it in the format of the page', () => {
    setDateField(q('.from'), '2026-03-05');
    expect(host.from.value).toBe('2026-03-05');
    expect(q<HTMLInputElement>('#from').value).toBe('05/03/2026');
  });

  it('writes what the person would type, from the input or from a selector; null empties', () => {
    setDateField(q('#to'), '1/2/2026');
    expect(host.to.value).toBe('2026-02-01');
    setDateField('.to', '31/02/2026');
    expect(host.to.value).toBeNull();
    expect(host.to.errors).toEqual({ noSuchDate: true });
    setDateField('#to', '2026-02-01');
    setDateField('.to', null);
    expect(host.to.value).toBeNull();
    expect(q<HTMLInputElement>('#to').value).toBe('');
  });

  it('refuses what is not one date field that takes text', () => {
    expect(() => setDateField(q('.both'), '2026-03-05')).toThrow(/2 date fields/);
    expect(() => setDateField('.at', '2026-03-05')).toThrow(/0 date fields/);
    expect(() => setDateField('.nothing', '2026-03-05')).toThrow(/no element matches/);
    host.from.disable();
    expect(() => setDateField('.from', '2026-03-05')).toThrow(/disabled or read-only/);
  });
});
