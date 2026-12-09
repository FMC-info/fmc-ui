import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FmcFormDialog } from './form-dialog';

@Component({
  imports: [FmcFormDialog],
  template: `
    <fmc-form-dialog
      header="Modifica cliente"
      [visible]="open()"
      [dirty]="dirty()"
      (cancelled)="cancelled = cancelled + 1; open.set(false)"
    >
      <input id="name" />
    </fmc-form-dialog>
  `,
})
class Host {
  readonly open = signal(true);
  readonly dirty = signal(false);
  cancelled = 0;
}

// Finestra con un form: niente chiusura con il clic fuori, conferma su Esc e X se ci sono modifiche.
describe('FmcFormDialog', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;

  const render = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const escape = () =>
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
  const closeButton = () => el.querySelector<HTMLButtonElement>('.fmc-form-dialog-close button')!;
  const confirmText = () => el.querySelector('.fmc-form-dialog-confirm')?.textContent ?? '';

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    await render();
  });
  afterEach(() => el.remove());

  it('shows the title as the accessible name and a named close button', () => {
    const dialog = el.querySelector('[role="dialog"]')!;
    const title = el.querySelector(`#${dialog.getAttribute('aria-labelledby')}`);
    expect(title?.textContent?.trim()).toBe('Modifica cliente');
    expect(closeButton().getAttribute('aria-label')).toBe('Chiudi');
  });

  it('does not close on a click outside, and keeps the focus in the form', async () => {
    const mask = el.querySelector<HTMLElement>('.p-dialog-mask')!;
    const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    mask.dispatchEvent(press);
    mask.click();
    await render();
    expect(host.cancelled).toBe(0);
    expect(host.open()).toBe(true);
    expect(press.defaultPrevented).toBe(true);
  });

  it('closes at once with Esc or the X when nothing changed', async () => {
    escape();
    await render();
    expect(host.cancelled).toBe(1);

    host.open.set(true);
    await render();
    closeButton().click();
    await render();
    expect(host.cancelled).toBe(2);
    expect(confirmText()).toBe('');
  });

  it('asks before losing changes, focusing «Continua a modificare»', async () => {
    host.dirty.set(true);
    await render();
    escape();
    await render();
    expect(host.cancelled).toBe(0);
    expect(confirmText()).toContain('Chiudere senza salvare?');
    expect(document.activeElement?.closest('.fmc-form-dialog-keep')).not.toBeNull();
  });

  it('keeps editing with «Continua a modificare» or a second Esc, and focus goes back', async () => {
    host.dirty.set(true);
    await render();
    const input = el.querySelector<HTMLInputElement>('#name')!;
    input.focus();
    closeButton().click();
    await render();
    el.querySelector<HTMLButtonElement>('.fmc-form-dialog-keep button')!.click();
    await render();
    expect(confirmText()).toBe('');
    expect(host.cancelled).toBe(0);
    expect(document.activeElement).toBe(input);

    escape();
    await render();
    escape();
    await render();
    expect(confirmText()).toBe('');
    expect(host.cancelled).toBe(0);
  });

  it('closes without saving after «Chiudi senza salvare»', async () => {
    host.dirty.set(true);
    await render();
    escape();
    await render();
    el.querySelector<HTMLButtonElement>('.fmc-form-dialog-discard button')!.click();
    await render();
    expect(host.cancelled).toBe(1);
    expect(host.open()).toBe(false);
  });

  it('ignores Esc when hidden or already handled by someone else', async () => {
    const handled = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    handled.preventDefault();
    document.dispatchEvent(handled);
    await render();
    expect(host.cancelled).toBe(0);

    host.open.set(false);
    await render();
    escape();
    await render();
    expect(host.cancelled).toBe(0);
  });
});
