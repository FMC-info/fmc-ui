import { Component, signal, viewChild, ChangeDetectionStrategy } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FmcFormDialog } from './form-dialog';

@Component({
  imports: [FmcFormDialog],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <button id="opener" type="button">Nuovo</button>
    <fmc-form-dialog
      header="Modifica cliente"
      [visible]="open()"
      [dirty]="dirty()"
      (cancelled)="cancelled = cancelled + 1; open.set(false)"
    >
      <input id="name" />
      <button id="cancel" type="button" (click)="dialog().requestClose('cancel-button')">
        Annulla
      </button>
    </fmc-form-dialog>
  `,
})
class Host {
  readonly open = signal(true);
  readonly dirty = signal(false);
  readonly dialog = viewChild.required(FmcFormDialog);
  cancelled = 0;
}

// Finestra con un form su <dialog>: niente chiusura con il clic fuori, conferma su Esc, X e
// «Annulla» se ci sono modifiche. Le regole sono provate senza DOM in close-guard.spec.ts;
// qui il collegamento con la finestra vera.
describe('FmcFormDialog', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;

  const render = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const formDialog = () => el.querySelector<HTMLDialogElement>('.fmc-form-dialog dialog')!;
  const confirmDialog = () =>
    el.querySelector<HTMLDialogElement>('.fmc-form-dialog-confirm dialog')!;
  const escape = (target: Element) =>
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
  const closeButton = () => formDialog().querySelector<HTMLButtonElement>('.fmc-dialog-close')!;
  const confirmText = () => (confirmDialog().open ? (confirmDialog().textContent ?? '') : '');

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    await render();
  });
  afterEach(() => el.remove());

  it('opens as a modal <dialog> named by its title, with a named close button', () => {
    expect(formDialog().open).toBe(true);
    const title = el.querySelector(`#${formDialog().getAttribute('aria-labelledby')}`);
    expect(title?.textContent?.trim()).toBe('Modifica cliente');
    expect(closeButton().getAttribute('aria-label')).toBe('Close');
  });

  it('puts the focus on the first field, not on the X', () => {
    expect(document.activeElement).toBe(el.querySelector('#name'));
  });

  it('does not close on a click outside, and keeps the focus in the form', async () => {
    const backdrop = formDialog().querySelector<HTMLElement>('.modal-backdrop')!;
    const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    backdrop.dispatchEvent(press);
    backdrop.click();
    await render();
    expect(host.cancelled).toBe(0);
    expect(formDialog().open).toBe(true);
    expect(press.defaultPrevented).toBe(true);
  });

  it('closes at once with Esc, the X or «Annulla» when nothing changed', async () => {
    escape(formDialog());
    await render();
    expect(host.cancelled).toBe(1);
    expect(formDialog().open).toBe(false);

    host.open.set(true);
    await render();
    closeButton().click();
    await render();
    expect(host.cancelled).toBe(2);

    host.open.set(true);
    await render();
    el.querySelector<HTMLButtonElement>('#cancel')!.click();
    await render();
    expect(host.cancelled).toBe(3);
    expect(confirmText()).toBe('');
  });

  it('asks before losing changes on «Annulla» too, focusing «Continua a modificare»', async () => {
    host.dirty.set(true);
    await render();
    el.querySelector<HTMLButtonElement>('#cancel')!.click();
    await render();
    expect(host.cancelled).toBe(0);
    expect(confirmText()).toContain('Close without saving?');
    expect(document.activeElement?.classList).toContain('fmc-form-dialog-keep');
  });

  it('keeps editing with «Continua a modificare» or Esc on the question, focus goes back', async () => {
    host.dirty.set(true);
    await render();
    const input = el.querySelector<HTMLInputElement>('#name')!;
    input.focus();
    escape(input);
    await render();
    el.querySelector<HTMLButtonElement>('.fmc-form-dialog-keep')!.click();
    await render();
    expect(confirmText()).toBe('');
    expect(host.cancelled).toBe(0);
    expect(formDialog().open).toBe(true);
    expect(document.activeElement).toBe(input);

    closeButton().click();
    await render();
    escape(document.activeElement!);
    await render();
    expect(confirmText()).toBe('');
    expect(host.cancelled).toBe(0);
  });

  it('closes without saving after «Chiudi senza salvare»', async () => {
    host.dirty.set(true);
    await render();
    escape(formDialog());
    await render();
    el.querySelector<HTMLButtonElement>('.fmc-form-dialog-discard')!.click();
    await render();
    expect(host.cancelled).toBe(1);
    expect(host.open()).toBe(false);
    expect(formDialog().open).toBe(false);
    expect(confirmDialog().open).toBe(false);
  });

  it('drops the question when the page closes the window while it is open', async () => {
    host.dirty.set(true);
    await render();
    escape(formDialog());
    await render();
    expect(confirmDialog().open).toBe(true);

    host.open.set(false);
    await render();
    expect(confirmDialog().open).toBe(false);

    host.dirty.set(false);
    host.open.set(true);
    await render();
    expect(confirmDialog().open).toBe(false);
    escape(formDialog());
    await render();
    expect(host.cancelled).toBe(1);
  });

  it('ignores Esc when hidden or already handled by someone else', async () => {
    const handled = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    handled.preventDefault();
    formDialog().dispatchEvent(handled);
    await render();
    expect(host.cancelled).toBe(0);

    host.open.set(false);
    await render();
    escape(formDialog());
    await render();
    expect(host.cancelled).toBe(0);
  });

  it('gives the focus back to the element that had it before opening', async () => {
    host.open.set(false);
    await render();
    const opener = el.querySelector<HTMLButtonElement>('#opener')!;
    opener.focus();
    host.open.set(true);
    await render();
    expect(document.activeElement).toBe(el.querySelector('#name'));
    escape(formDialog());
    await render();
    expect(document.activeElement).toBe(opener);
  });
});
