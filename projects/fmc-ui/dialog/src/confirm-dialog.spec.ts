import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FmcConfirmDialog } from './confirm-dialog';

@Component({
  imports: [FmcConfirmDialog],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <button id="opener" type="button">Elimina cliente</button>
    <fmc-confirm-dialog
      header="Conferma eliminazione"
      message="Il cliente verrà eliminato."
      confirmLabel="Elimina"
      cancelLabel="Annulla"
      [visible]="open()"
      [danger]="danger()"
      [busy]="busy()"
      [error]="error()"
      (confirmed)="confirmed = confirmed + 1"
      (cancelled)="cancelled = cancelled + 1; open.set(false)"
    >
      <ul id="conflicts">
        <li>Intervento del 12/01</li>
      </ul>
    </fmc-confirm-dialog>
  `,
})
class Host {
  readonly open = signal(false);
  readonly danger = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  confirmed = 0;
  cancelled = 0;
}

// Finestra di conferma su fmc-dialog (U05): le regole di chiusura comuni sono in dialog.spec.ts
// e close-guard.spec.ts; qui i pulsanti, lo stato occupato, l'errore e il focus.
describe('FmcConfirmDialog', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;

  const render = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const dialog = () => el.querySelector<HTMLDialogElement>('fmc-confirm-dialog dialog')!;
  const confirmButton = () => el.querySelector<HTMLButtonElement>('.fmc-confirm-dialog-confirm')!;
  const cancelButton = () => el.querySelector<HTMLButtonElement>('.fmc-confirm-dialog-cancel')!;
  const closeButton = () => dialog().querySelector<HTMLButtonElement>('.fmc-dialog-close');
  const backdrop = () => dialog().querySelector<HTMLElement>('.modal-backdrop')!;
  const escape = (target: Element) =>
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
  const openFrom = async (opener: HTMLElement) => {
    opener.focus();
    host.open.set(true);
    await render();
  };
  const opener = () => el.querySelector<HTMLElement>('#opener')!;

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    await render();
  });
  afterEach(() => el.remove());

  it('stays closed, with nothing inside, until visible', () => {
    expect(dialog().open).toBe(false);
    expect(el.querySelector('#conflicts')).toBeNull();
    expect(cancelButton()).toBeNull();
  });

  it('opens as a modal <dialog> named by its title, with message and projected content', async () => {
    await openFrom(opener());
    expect(dialog().open).toBe(true);
    const title = el.querySelector(`#${dialog().getAttribute('aria-labelledby')}`);
    expect(title?.textContent?.trim()).toBe('Conferma eliminazione');
    expect(dialog().textContent).toContain('Il cliente verrà eliminato.');
    expect(el.querySelector('#conflicts li')?.textContent).toBe('Intervento del 12/01');
    expect(confirmButton().textContent?.trim()).toBe('Elimina');
    expect(cancelButton().textContent?.trim()).toBe('Annulla');
  });

  it('has English texts by default', async () => {
    @Component({
      imports: [FmcConfirmDialog],
      changeDetection: ChangeDetectionStrategy.Eager,
      template: `<fmc-confirm-dialog visible />`,
    })
    class Plain {}
    const plain = TestBed.createComponent(Plain);
    const plainEl = plain.nativeElement as HTMLElement;
    document.body.appendChild(plainEl);
    plain.detectChanges();
    await plain.whenStable();
    expect(plainEl.querySelector('.fmc-confirm-dialog-confirm')?.textContent?.trim()).toBe(
      'Confirm',
    );
    expect(plainEl.querySelector('.fmc-confirm-dialog-cancel')?.textContent?.trim()).toBe('Cancel');
    expect(plainEl.querySelector('.fmc-dialog-close')?.getAttribute('aria-label')).toBe('Close');
    plainEl.remove();
  });

  it('has buttons of type button, so it never submits a form around it', async () => {
    await openFrom(opener());
    expect(confirmButton().type).toBe('button');
    expect(cancelButton().type).toBe('button');
    expect(closeButton()!.type).toBe('button');
  });

  it('emits confirmed from the confirm button and cancelled from «Annulla»', async () => {
    await openFrom(opener());
    confirmButton().click();
    await render();
    expect(host.confirmed).toBe(1);
    expect(host.cancelled).toBe(0);
    // Non chiude da sé: lo fa la pagina, dopo la richiesta
    expect(dialog().open).toBe(true);

    cancelButton().click();
    await render();
    expect(host.cancelled).toBe(1);
    expect(host.confirmed).toBe(1);
    expect(dialog().open).toBe(false);
  });

  it('cancels on Esc, the X and a click outside, giving the focus back to the opener', async () => {
    await openFrom(opener());
    escape(document.activeElement!);
    await render();
    expect(host.cancelled).toBe(1);
    expect(document.activeElement).toBe(opener());

    await openFrom(opener());
    closeButton()!.click();
    await render();
    expect(host.cancelled).toBe(2);

    await openFrom(opener());
    backdrop().click();
    await render();
    expect(host.cancelled).toBe(3);
    expect(dialog().open).toBe(false);
    expect(document.activeElement).toBe(opener());
    expect(host.confirmed).toBe(0);
  });

  describe('danger', () => {
    it('puts the focus on «Annulla» and paints the confirm button as an error', async () => {
      await openFrom(opener());
      expect(document.activeElement).toBe(cancelButton());
      expect(confirmButton().classList).toContain('btn-error');
      expect(confirmButton().classList).not.toContain('btn-primary');
    });

    it('without danger puts the focus on the confirm button, painted as primary', async () => {
      host.danger.set(false);
      await openFrom(opener());
      expect(document.activeElement).toBe(confirmButton());
      expect(confirmButton().classList).toContain('btn-primary');
      expect(confirmButton().classList).not.toContain('btn-error');
    });
  });

  describe('busy', () => {
    it('turns the buttons off and shows the loading indicator on the confirm button', async () => {
      await openFrom(opener());
      expect(confirmButton().querySelector('.loading')).toBeNull();
      host.busy.set(true);
      await render();
      expect(confirmButton().disabled).toBe(true);
      expect(cancelButton().disabled).toBe(true);
      expect(confirmButton().querySelector('.loading')).not.toBeNull();
      confirmButton().click();
      cancelButton().click();
      expect(host.confirmed).toBe(0);
      expect(host.cancelled).toBe(0);
    });

    it('cannot be closed: no X, and Esc and a click outside do nothing', async () => {
      host.busy.set(true);
      await openFrom(opener());
      expect(closeButton()).toBeNull();
      escape(dialog());
      backdrop().click();
      // Un `cancel` del browser (es. il tasto Indietro su Android) segue le stesse regole
      dialog().dispatchEvent(new Event('cancel', { cancelable: true }));
      await render();
      expect(host.cancelled).toBe(0);
      expect(dialog().open).toBe(true);
    });

    it('can be closed again, and the focus returns to the initial button, once it ends', async () => {
      await openFrom(opener());
      host.busy.set(true);
      await render();
      // Con i pulsanti spenti il focus esce dal pulsante: lo simulo mettendolo sulla finestra
      dialog().tabIndex = -1;
      dialog().focus();
      expect(document.activeElement).toBe(dialog());
      host.busy.set(false);
      await render();
      expect(closeButton()).not.toBeNull();
      expect(document.activeElement).toBe(cancelButton());
      escape(document.activeElement!);
      await render();
      expect(host.cancelled).toBe(1);
    });
  });

  describe('error', () => {
    it('is shown inside the window in an element with role="alert"', async () => {
      await openFrom(opener());
      expect(dialog().querySelector('[role="alert"]')).toBeNull();
      host.error.set('Impossibile eliminare: ci sono 3 interventi collegati.');
      await render();
      const alert = dialog().querySelector('[role="alert"]');
      expect(alert?.textContent).toContain(
        'Impossibile eliminare: ci sono 3 interventi collegati.',
      );
      // Il messaggio resta, e la finestra non si chiude da sola
      expect(dialog().open).toBe(true);
      expect(dialog().textContent).toContain('Il cliente verrà eliminato.');

      host.error.set('');
      await render();
      expect(dialog().querySelector('[role="alert"]')).toBeNull();
    });
  });
});
