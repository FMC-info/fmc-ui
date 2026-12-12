import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import type { FmcWeeklyHours } from './hours-logic';
import { FmcOpeningHoursField } from './opening-hours-field';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const open = { all_day: false, intervals: [{ opens: '09:00', closes: '18:00' }] };
const closed = { all_day: false, intervals: [] };

@Component({
  imports: [ReactiveFormsModule, FmcOpeningHoursField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-opening-hours-field
      fieldId="h"
      label="Opening hours"
      [help]="help()"
      [tooltip]="tooltip()"
      [allowCopy]="allowCopy()"
      [formControl]="hours"
    />
  `,
})
class Host {
  readonly help = signal<string | null>(null);
  readonly tooltip = signal<string | null>(null);
  readonly allowCopy = signal(true);
  readonly hours = new FormControl<FmcWeeklyHours | null>({
    ...Object.fromEntries(DAYS.map((d) => [d, closed])),
    monday: open,
    tuesday: open,
  } as unknown as FmcWeeklyHours);
}

@Component({
  imports: [ReactiveFormsModule, FmcOpeningHoursField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `<fmc-opening-hours-field
    fieldId="h"
    label="Opening hours"
    allowCopy="false"
    [formControl]="hours"
  />`,
})
class AttributeHost {
  readonly hours = new FormControl<FmcWeeklyHours | null>({
    ...Object.fromEntries(DAYS.map((d) => [d, closed])),
    monday: open,
  } as unknown as FmcWeeklyHours);
}

describe('fmc-opening-hours-field: allowCopy', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;
  const settle = () => {
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
  };
  const byId = (id: string) => el.querySelector<HTMLElement>(`[id="${id}"]`)!;
  const copyButtons = () => el.querySelectorAll('.fmc-hours-copy-trigger');
  const panel = () => el.querySelector('.fmc-hours-copy');

  beforeEach(() => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    settle();
  });

  it('is on by default: every open day has «Copy to other days»', () => {
    expect(copyButtons()).toHaveLength(2);
  });

  it('off: no «Copy» button and no box, the other buttons stay', () => {
    host.allowCopy.set(false);
    settle();
    expect(copyButtons()).toHaveLength(0);
    expect(el.textContent).not.toContain('Copy to other days');
    expect(panel()).toBeNull();
    expect(el.querySelectorAll('.fmc-hours-action')).toHaveLength(2);
    expect(byId('h-monday-0-opens')).not.toBeNull();
  });

  it('off from the start with the attribute allowCopy="false"', () => {
    const attribute = TestBed.createComponent(AttributeHost);
    attribute.detectChanges();
    TestBed.tick();
    attribute.detectChanges();
    expect(
      (attribute.nativeElement as HTMLElement).querySelectorAll('.fmc-hours-copy-trigger'),
    ).toHaveLength(0);
  });

  it('switching it off with the box open closes the box and keeps the focus on the day', () => {
    byId('h-monday-copy').click();
    settle();
    expect(panel()).not.toBeNull();
    expect(panel()!.contains(document.activeElement)).toBe(true);
    host.allowCopy.set(false);
    settle();
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(byId('h-monday-switch'));
  });

  it('switching it off with the focus on a «Copy» button moves the focus to that day', () => {
    byId('h-tuesday-copy').focus();
    expect(document.activeElement).toBe(byId('h-tuesday-copy'));
    host.allowCopy.set(false);
    settle();
    expect(document.activeElement).toBe(byId('h-tuesday-switch'));
  });

  it('does not steal the focus when it was elsewhere', () => {
    byId('h-monday-switch').focus();
    host.allowCopy.set(false);
    settle();
    expect(document.activeElement).toBe(byId('h-monday-switch'));
  });

  it('turning it on again brings the buttons back, with the box closed', () => {
    byId('h-monday-copy').click();
    settle();
    host.allowCopy.set(false);
    settle();
    host.allowCopy.set(true);
    settle();
    expect(copyButtons()).toHaveLength(2);
    expect(panel()).toBeNull();
    expect(byId('h-monday-copy').getAttribute('aria-expanded')).toBe('false');
  });
});

describe('fmc-opening-hours-field: help text', () => {
  const setup = () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    return { fixture, host: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
  };
  const settle = (fixture: ComponentFixture<Host>) => {
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
  };

  it('puts a help longer than 40 characters in the bubble, and describes the group with it', () => {
    const { fixture, host, el } = setup();
    host.help.set('x'.repeat(41));
    settle(fixture);
    const group = el.querySelector('fieldset.fmc-hours')!;
    expect(el.querySelector('.fmc-field-help')).toBeNull();
    expect(el.querySelector('[id="h-tip"]')!.textContent).toBe('x'.repeat(41));
    expect(group.getAttribute('aria-describedby')).toBe('h-tip');
    expect(group.querySelector('legend .fmc-field-tip-button')).not.toBeNull();
  });

  it('names the group with its label only, not with the dot', () => {
    const { fixture, host, el } = setup();
    host.help.set('x'.repeat(60));
    settle(fixture);
    const group = el.querySelector('fieldset.fmc-hours')!;
    expect(group.querySelector('.fmc-field-tip-button')).not.toBeNull();
    expect(group.getAttribute('aria-labelledby')).toBe('h-label');
    expect(el.querySelector('[id="h-label"]')!.textContent!.trim()).toBe('Opening hours');
  });

  it('keeps a help of 40 characters under the field', () => {
    const { fixture, host, el } = setup();
    host.help.set('x'.repeat(40));
    settle(fixture);
    expect(el.querySelector('.fmc-field-help')!.textContent).toBe('x'.repeat(40));
    expect(el.querySelector('.fmc-field-tip')).toBeNull();
    expect(el.querySelector('fieldset.fmc-hours')!.getAttribute('aria-describedby')).toBe('h-help');
  });

  it('joins tooltip and long help in one dot', () => {
    const { fixture, host, el } = setup();
    host.tooltip.set('For the staff.');
    host.help.set('y'.repeat(60));
    settle(fixture);
    expect(el.querySelectorAll('.fmc-field-tip-button')).toHaveLength(1);
    expect(el.querySelector('[id="h-tip"]')!.textContent).toBe(`For the staff.\n${'y'.repeat(60)}`);
  });
});
