import { Component, ChangeDetectionStrategy } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { chooseOption, optionLabels } from '@fmc/ui/testing';
import { FmcDateField } from './date-field';
import { monthNames, yearOf, yearRange } from './date-parts';

describe('date parts', () => {
  it('names the months in the language of the page, with a capital letter', () => {
    expect(monthNames('it').slice(0, 2)).toEqual(['Gennaio', 'Febbraio']);
    expect(monthNames('en')[11]).toBe('December');
    expect(monthNames('it')).toHaveLength(12);
  });

  it('lists the years from the newest, from the metadata or ten around this year', () => {
    const now = new Date(2026, 5, 1);
    expect(yearRange('2023', 2025, now)).toEqual([2025, 2024, 2023]);
    expect(yearRange('2024-01-01', null, now)).toEqual([
      2036, 2035, 2034, 2033, 2032, 2031, 2030, 2029, 2028, 2027, 2026, 2025, 2024,
    ]);
    const around = yearRange(null, null, now);
    expect(around[0]).toBe(2036);
    expect(around.at(-1)).toBe(2016);
    expect(around).toHaveLength(21);
  });

  it('reads the year at the start of a value', () => {
    expect(yearOf('2026-03-15')).toBe(2026);
    expect(yearOf(2020)).toBe(2020);
    expect(yearOf('')).toBeNull();
    expect(yearOf('abc')).toBeNull();
  });
});

@Component({
  imports: [ReactiveFormsModule, FmcDateField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-date-field fieldId="y" label="Year" mode="year" min="2024" max="2026" [formControl]="y" />
    <fmc-date-field
      fieldId="ym"
      label="Start"
      mode="year-month"
      min="2025"
      max="2026"
      [formControl]="ym"
    />
    <fmc-date-field fieldId="m" label="Month" mode="month" [formControl]="m" />
  `,
})
class Host {
  readonly y = new FormControl<number | null>(2025);
  readonly ym = new FormControl<string | null>('2026-03');
  readonly m = new FormControl<number | null>(null);
}

describe('fmc-date-field modes', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;
  // `year` and `month` are the select of the package; `year-month` is one text field
  const select = (id: string) => el.querySelector<HTMLButtonElement>(`#${id}`)!;
  const text = () => el.querySelector<HTMLInputElement>('#ym')!;
  const shown = (id: string) => select(id).textContent!.trim();
  const choose = async (id: string, label: string) => {
    chooseOption(select(id), label);
    await fixture.whenStable();
  };
  const type = async (value: string) => {
    text().value = value;
    text().dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({});
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('chooses only the year, as a number, from the newest', async () => {
    expect(el.querySelector('select')).toBeNull();
    expect(optionLabels(select('y'))).toEqual(['Select…', '2026', '2025', '2024']);
    expect(shown('y')).toBe('2025');
    await choose('y', '2024');
    expect(host.y.value).toBe(2024);
    await choose('y', 'Select…');
    expect(host.y.value).toBeNull();
  });

  it('writes year and month in one field, not two selects nor input type=month', async () => {
    expect(el.querySelector('input[type="month"]')).toBeNull();
    expect(el.querySelector('#ym-year')).toBeNull();
    expect(el.querySelector('label[for="ym"]')!.textContent!.trim()).toBe('Start');
    expect(text().value).toBe('03/2026');
    await type('11/2026');
    expect(host.ym.value).toBe('2026-11');
  });

  it('says the date is incomplete while only one part is written', async () => {
    await type('3/');
    expect(host.ym.value).toBeNull();
    expect(host.ym.errors).toEqual({ incomplete: true });
    await type('3/2025');
    expect(host.ym.value).toBe('2025-03');
    expect(host.ym.valid).toBe(true);
    host.ym.reset();
    await fixture.whenStable();
    expect(text().value).toBe('');
  });

  it('marks year-month touched only when the focus leaves the whole field', async () => {
    const blur = (from: Element, to: Element | null) => {
      from.dispatchEvent(new FocusEvent('blur', { relatedTarget: to }));
    };
    const button = el.querySelector('#ym')!.parentElement!.querySelector('button')!;
    host.ym.reset();
    await type('4/');
    blur(text(), button);
    expect(host.ym.touched).toBe(false);
    blur(button, document.body);
    expect(host.ym.touched).toBe(true);
    expect(host.ym.errors).toEqual({ incomplete: true });
  });

  it('chooses only the month, 1 to 12', async () => {
    expect(optionLabels(select('m'))).toHaveLength(13);
    await choose('m', 'December');
    expect(host.m.value).toBe(12);
  });

  it('keeps ids, errors, states and a saved year out of the list in the select', async () => {
    expect(el.querySelectorAll('fmc-date-field .fmc-field-label')).toHaveLength(3);
    host.y.setValue(2001);
    await fixture.whenStable();
    expect(shown('y')).toBe('2001');
    expect(optionLabels(select('y'))).toContain('2001');
    host.m.addValidators(Validators.required);
    host.m.updateValueAndValidity();
    host.m.markAsTouched();
    await fixture.whenStable();
    expect(el.querySelector('#m-error')!.textContent!.trim()).toBe('This field is required.');
    expect(select('m').getAttribute('aria-invalid')).toBe('true');
    expect(select('m').getAttribute('aria-describedby')).toBe('m-error');
    host.m.disable();
    await fixture.whenStable();
    expect(select('m').disabled).toBe(true);
    host.m.enable();
    host.m.setValue(2);
    await fixture.whenStable();
    expect(select('m').disabled).toBe(false);
    expect(shown('m')).toBe('February');
    expect(el.querySelector('#m-error')).toBeNull();
  });
});
