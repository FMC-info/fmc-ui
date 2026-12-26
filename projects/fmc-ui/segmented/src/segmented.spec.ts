/// <reference types="node" />
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { readFileSync } from 'node:fs';
import { FmcSegmented, type FmcSegmentedOption } from './segmented';

const OPTIONS: FmcSegmentedOption<string>[] = [
  { value: 'day', label: 'Day', tip: 'Shows one day.' },
  { value: 'week', label: 'Week', tip: 'Shows one week.', disabledReason: 'No week yet.' },
  { value: 'month', label: 'Month', tip: 'Shows one month.', icon: 'calendar3' },
];

@Component({
  imports: [FmcSegmented],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `<fmc-segmented label="View" [options]="options" [(value)]="view" />`,
})
class Host {
  readonly options = OPTIONS;
  readonly view = signal('day');
}

describe('fmc-segmented', () => {
  let fixture: ComponentFixture<Host>;
  let el: HTMLElement;

  const buttons = () => Array.from(el.querySelectorAll<HTMLButtonElement>('button'));
  const pressed = () => buttons().map((button) => button.getAttribute('aria-pressed'));
  const press = (key: string) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    document.activeElement!.dispatchEvent(event);
    return event;
  };

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    await fixture.whenStable();
  });

  afterEach(() => el.remove());

  it('is a named group of buttons, one of them pressed', () => {
    const group = el.querySelector('fmc-segmented')!;
    expect(group.getAttribute('role')).toBe('group');
    expect(group.getAttribute('aria-label')).toBe('View');
    expect(pressed()).toEqual(['true', 'false', 'false']);
    expect(buttons().every((button) => button.type === 'button')).toBe(true);
    expect(buttons()[2].querySelector('.bi-calendar3')).not.toBeNull();
    expect(buttons()[0].getAttribute('aria-description')).toBe('Shows one day.');
  });

  it('takes the choice of a click', async () => {
    buttons()[2].click();
    await fixture.whenStable();
    expect(fixture.componentInstance.view()).toBe('month');
    expect(pressed()).toEqual(['false', 'false', 'true']);
  });

  it('follows the value given from outside', async () => {
    fixture.componentInstance.view.set('month');
    await fixture.whenStable();
    expect(pressed()).toEqual(['false', 'false', 'true']);
  });

  it('disables an option with its reason, visible and for screen readers', () => {
    const off = buttons()[1];
    expect(off.disabled).toBe(true);
    const box = off.closest<HTMLElement>('.fmc-disabled-reason')!;
    expect(box.getAttribute('data-tip')).toBe('No week yet.');
    expect(box.getAttribute('tabindex')).toBe('0');
    const id = off.getAttribute('aria-describedby')!;
    expect(box.getAttribute('aria-describedby')).toBe(id);
    const reason = el.querySelector(`#${id}`)!;
    expect(reason.textContent).toBe('No week yet.');
    expect(reason.classList.contains('sr-only')).toBe(true);
    // The reason is the bubble: never a second one on the button
    expect(off.getAttribute('aria-description')).toBeNull();
  });

  it('moves the focus with the left and right arrows, also onto a disabled option', () => {
    const box = buttons()[1].closest<HTMLElement>('.fmc-segmented-item')!;
    buttons()[0].focus();
    expect(press('ArrowRight').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(box);
    press('ArrowRight');
    expect(document.activeElement).toBe(buttons()[2]);
    press('ArrowRight');
    expect(document.activeElement).toBe(buttons()[0]);
    press('ArrowLeft');
    expect(document.activeElement).toBe(buttons()[2]);
    expect(press('ArrowDown').defaultPrevented).toBe(false);
    // Moving chooses nothing
    expect(fixture.componentInstance.view()).toBe('day');
  });
});

describe('segmented.css', () => {
  const css = readFileSync('projects/fmc-ui/styles/segmented.css', 'utf8').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  );

  it('shows the reason also with the focus on the box of a disabled option', () => {
    const flat = css.replace(/\s+/g, ' ').replaceAll('( ', '(').replaceAll(' )', ')');
    const focused =
      ".fmc-segmented-item.fmc-disabled-reason.tooltip[data-tip]:not([data-tip='']):focus";
    expect(flat).toContain(`:where(${focused})::before, :where(${focused})::after { opacity: 1;`);
    expect(flat).toContain('.fmc-disabled-reason.tooltip[data-tip])::before { max-width: 9rem;');
  });

  it('grows the buttons to 44 px on touch and never gives the pointer back to a disabled one', () => {
    expect(css).toMatch(/pointer: coarse[\s\S]*--size: 2\.75rem/);
    expect(css).not.toContain('pointer-events');
  });
});
