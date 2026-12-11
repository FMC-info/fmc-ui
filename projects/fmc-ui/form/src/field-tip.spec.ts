import { Component, ChangeDetectionStrategy } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { FmcFormDialog } from '@fmc/ui/dialog';
import { FmcCheckboxGroupField } from './checkbox-group-field';
import { FMC_FIELD_TIP_CLOSE_MS } from './field-tip';
import { FmcTextField } from './text-field';

@Component({
  imports: [ReactiveFormsModule, FmcTextField, FmcCheckboxGroupField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-text-field
      fieldId="mail"
      label="Email"
      help="Work address"
      tooltip="We only use it to reply."
      [formControl]="mail"
    />
    <fmc-text-field fieldId="plain" label="Plain" [formControl]="plain" />
    <fmc-checkbox-group-field
      fieldId="perms"
      label="Permissions"
      tooltip="What the user can do."
      [options]="[{ value: 1, label: 'Read' }]"
      [formControl]="perms"
    />
  `,
})
class Host {
  readonly mail = new FormControl<string | null>(null);
  readonly plain = new FormControl<string | null>(null);
  readonly perms = new FormControl<number[] | null>([]);
}

// Un campo con tooltip dentro una finestra con un form: Esc sul campo deve chiudere il fumetto
@Component({
  imports: [ReactiveFormsModule, FmcTextField, FmcFormDialog],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-form-dialog [visible]="true" header="Edit" (cancelled)="cancelled()">
      <fmc-text-field fieldId="inner" label="Inner" tooltip="Some help." [formControl]="inner" />
    </fmc-form-dialog>
  `,
})
class DialogHost {
  readonly inner = new FormControl<string | null>(null);
  cancelled: () => void = () => undefined;
}

describe('fmc-field-tip', () => {
  let fixture: ComponentFixture<Host>;
  let el: HTMLElement;
  const button = (id = 'mail') =>
    el.querySelector<HTMLButtonElement>(`#${id}-tip`)!.parentElement!.querySelector('button')!;
  const bubble = (id = 'mail') => el.querySelector<HTMLElement>(`#${id}-tip`)!;
  const open = (id = 'mail') => bubble(id).classList.contains('fmc-field-tip-open');
  const fire = async (target: Element, type: string) => {
    target.dispatchEvent(new Event(type));
    await fixture.whenStable();
  };
  // pointerdown con il tipo di puntatore (jsdom non ha PointerEvent), poi il clic
  const press = async (target: HTMLElement, pointerType: string) => {
    const down = new Event('pointerdown');
    Object.defineProperty(down, 'pointerType', { value: pointerType });
    target.dispatchEvent(down);
    target.click();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  afterEach(() => vi.useRealTimers());

  it('puts a named button next to the label, outside it, and describes the field with the text', () => {
    const tip = button();
    expect(tip.getAttribute('aria-label')).toBe('More information about Email');
    expect(tip.closest('label')).toBeNull();
    expect(tip.getAttribute('aria-expanded')).toBe('false');
    expect(bubble().getAttribute('role')).toBe('tooltip');
    expect(bubble().textContent).toBe('We only use it to reply.');
    expect(el.querySelector('#mail')!.getAttribute('aria-describedby')).toBe('mail-help mail-tip');
    expect(open()).toBe(false);
  });

  it('has no button without a tooltip', () => {
    expect(el.querySelector('#plain-tip')).toBeNull();
    expect(el.querySelector('#plain')!.closest('fmc-text-field')!.querySelector('button')).toBe(
      null,
    );
  });

  it('opens with the keyboard focus and closes with Esc, without closing a dialog', async () => {
    await fire(button(), 'focus');
    expect(open()).toBe(true);
    expect(button().getAttribute('aria-expanded')).toBe('true');
    const esc = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    document.dispatchEvent(esc);
    await fixture.whenStable();
    expect(open()).toBe(false);
    expect(esc.defaultPrevented).toBe(true);
    // A tooltip already closed leaves Esc to the page
    const again = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    document.dispatchEvent(again);
    expect(again.defaultPrevented).toBe(false);
    await fire(button(), 'blur');
    await fire(button(), 'focus');
    expect(open()).toBe(true);
  });

  it('stays open while the pointer moves from the dot to the bubble', async () => {
    // Con i timer finti whenStable non finisce: si aggiorna a mano
    vi.useFakeTimers();
    const step = (target: Element, type: string) => {
      target.dispatchEvent(new Event(type));
      fixture.detectChanges();
    };
    step(button(), 'mouseenter');
    expect(open()).toBe(true);
    step(button(), 'mouseleave');
    step(bubble(), 'mouseenter');
    vi.advanceTimersByTime(FMC_FIELD_TIP_CLOSE_MS * 2);
    fixture.detectChanges();
    expect(open()).toBe(true);
    step(bubble(), 'mouseleave');
    vi.advanceTimersByTime(FMC_FIELD_TIP_CLOSE_MS);
    fixture.detectChanges();
    expect(open()).toBe(false);
  });

  it('opens with a tap and closes with a second tap', async () => {
    await press(button(), 'touch');
    expect(open()).toBe(true);
    await press(button(), 'touch');
    expect(open()).toBe(false);
  });

  it('stays open when the mouse clicks the dot it is already over', async () => {
    await fire(button(), 'mouseenter');
    expect(open()).toBe(true);
    await press(button(), 'mouse');
    expect(open()).toBe(true);
  });

  it('closes only the bubble with Esc inside a form dialog', async () => {
    TestBed.resetTestingModule();
    const dialogFixture = TestBed.createComponent(DialogHost);
    await dialogFixture.whenStable();
    const root = dialogFixture.nativeElement as HTMLElement;
    document.body.appendChild(root);
    const cancelled = vi.fn();
    dialogFixture.componentInstance.cancelled = cancelled;
    const tip = root.querySelector<HTMLButtonElement>('.fmc-field-tip-button')!;
    tip.dispatchEvent(new Event('focus'));
    await dialogFixture.whenStable();
    const input = root.querySelector<HTMLInputElement>('#inner')!;
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    input.dispatchEvent(esc);
    await dialogFixture.whenStable();
    expect(esc.defaultPrevented).toBe(true);
    expect(root.querySelector('.fmc-field-tip-open')).toBeNull();
    expect(cancelled).not.toHaveBeenCalled();
    // Fumetto chiuso: il prossimo Esc torna alla finestra
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await dialogFixture.whenStable();
    expect(cancelled).toHaveBeenCalledTimes(1);
    root.remove();
  });

  it('works on a checkbox group too, in the legend', async () => {
    const tip = button('perms');
    expect(tip.closest('legend')).not.toBeNull();
    expect(el.querySelector('fieldset')!.getAttribute('aria-describedby')).toBe('perms-tip');
    await fire(tip, 'focus');
    expect(open('perms')).toBe(true);
  });
});
