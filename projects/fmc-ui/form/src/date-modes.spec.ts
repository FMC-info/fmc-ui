import { Component, ChangeDetectionStrategy } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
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
  const select = (id: string) => el.querySelector<HTMLSelectElement>(`#${id}`)!;
  const texts = (id: string) => [...select(id).options].map((o) => o.textContent!.trim());
  const choose = async (id: string, value: string) => {
    select(id).value = value;
    select(id).dispatchEvent(new Event('change'));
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
    expect(texts('y')).toEqual(['Select…', '2026', '2025', '2024']);
    expect(select('y').value).toBe('2025');
    await choose('y', '2024');
    expect(host.y.value).toBe(2024);
    await choose('y', '');
    expect(host.y.value).toBeNull();
  });

  it('chooses year and month with two named selects, not input type=month', async () => {
    expect(el.querySelector('input[type="month"]')).toBeNull();
    expect(select('ym').getAttribute('aria-label')).toBe('Start (Month)');
    expect(select('ym-year').getAttribute('aria-label')).toBe('Start (Year)');
    expect(texts('ym')[0]).toBe('Month');
    expect(texts('ym-year')).toEqual(['Year', '2026', '2025']);
    expect(select('ym').value).toBe('3');
    expect(select('ym-year').value).toBe('2026');
    await choose('ym', '11');
    expect(host.ym.value).toBe('2026-11');
  });

  it('says the date is incomplete while only one part is chosen', async () => {
    await choose('ym-year', '');
    expect(host.ym.value).toBeNull();
    expect(host.ym.errors).toEqual({ incomplete: true });
    await choose('ym-year', '2025');
    expect(host.ym.value).toBe('2025-03');
    expect(host.ym.valid).toBe(true);
    host.ym.reset();
    await fixture.whenStable();
    expect(select('ym').value).toBe('');
    expect(select('ym-year').value).toBe('');
  });

  it('marks year-month touched only when the focus leaves both selects', async () => {
    const focusout = (from: Element, to: Element | null) => {
      const event = new FocusEvent('focusout', { bubbles: true, relatedTarget: to });
      from.dispatchEvent(event);
    };
    host.ym.reset();
    await choose('ym', '4');
    focusout(select('ym'), select('ym-year'));
    expect(host.ym.touched).toBe(false);
    focusout(select('ym-year'), document.body);
    expect(host.ym.touched).toBe(true);
    expect(host.ym.errors).toEqual({ incomplete: true });
  });

  it('chooses only the month, 1 to 12', async () => {
    expect(texts('m')).toHaveLength(13);
    await choose('m', '12');
    expect(host.m.value).toBe(12);
  });
});
