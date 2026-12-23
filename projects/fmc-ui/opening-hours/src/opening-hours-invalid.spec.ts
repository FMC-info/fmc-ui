import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import type { FmcWeeklyHours } from './hours-logic';
import { FmcOpeningHoursField } from './opening-hours-field';

const week = (opens: string, closes: string) =>
  ({ monday: { all_day: false, intervals: [{ opens, closes }] } }) as unknown as FmcWeeklyHours;

@Component({
  imports: [ReactiveFormsModule, FmcOpeningHoursField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `<fmc-opening-hours-field
    label="Opening hours"
    [error]="error()"
    [readonly]="readonly()"
    [formControl]="hours"
  />`,
})
class Host {
  readonly error = signal<string | null>(null);
  readonly readonly = signal(false);
  readonly hours = new FormControl<FmcWeeklyHours | null>(week('09:00', '18:00'));
}

describe('U34: fmc-field-invalid on fmc-opening-hours-field', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;
  const settle = () => {
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
  };
  const inError = () =>
    el.querySelector('fmc-opening-hours-field')!.classList.contains('fmc-field-invalid');

  beforeEach(() => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    settle();
  });

  it('is off with no error', () => {
    expect(inError()).toBe(false);
  });

  it('is on with the error of the field', () => {
    host.error.set('Not accepted.');
    settle();
    expect(inError()).toBe(true);
  });

  it('is on with an error of a day, and off when the day is fixed', () => {
    host.hours.setValue(week('09:00', '09:00'));
    settle();
    expect(inError()).toBe(true);
    host.hours.setValue(week('09:00', '10:00'));
    settle();
    expect(inError()).toBe(false);
  });

  it('is off in read-only mode, where the errors of the days are not shown', () => {
    host.readonly.set(true);
    host.hours.setValue(week('09:00', '09:00'));
    settle();
    expect(inError()).toBe(false);
  });
});
