import {
  afterRenderEffect,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';
import { FMC_DIALOG_TEXTS } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import { FmcDialog } from './dialog';

/**
 * Finestra di conferma su `fmc-dialog` (U05, una sola per tipo): eliminazione, conferma `409`
 * (`confirm_required`) e azioni di riga da confermare. Non sa che cosa sta confermando: la
 * pagina tiene la logica (richiesta, esito, ricarica) e passa testi e contenuto.
 *
 * - `confirmed` e `cancelled` non chiudono da soli: la pagina mette `visible` a falso. `cancelled`
 *   arriva da «Annulla», Esc, la X e il clic fuori (è una conferma, non c'è lavoro da perdere,
 *   a differenza di `fmc-form-dialog`); al ritorno il focus va a chi ha aperto la finestra.
 * - `danger`: il pulsante di conferma è `btn-error` e il focus iniziale va su «Annulla», la
 *   scelta che non cambia dati (un Invio distratto non elimina); senza `danger` il pulsante è
 *   `btn-primary` e il focus iniziale va su di lui.
 * - `busy`: richiesta in corso. Pulsanti spenti con l'indicatore sul pulsante di conferma, e
 *   niente chiusura con Esc, X o clic fuori. Quando torna falso (es. la richiesta è fallita e la
 *   finestra resta aperta con `error`) il focus, perso con i pulsanti spenti, torna al pulsante
 *   iniziale.
 * - `error`: testo in un `role="alert"` dentro la finestra, per esempio il `detail` del `400` di
 *   `ProtectedError` con i record collegati.
 * - Il contenuto proiettato sta sotto il messaggio: l'elenco dei conflitti del `409`, i dati del
 *   record da eliminare o un campo da compilare lo fornisce la feature (K02).
 */
@Component({
  selector: 'fmc-confirm-dialog',
  imports: [FmcDialog, FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .fmc-confirm-dialog-message {
      margin: 0 0 12px;
    }
    .fmc-confirm-dialog-error {
      margin-top: 12px;
    }
  `,
  template: `
    <fmc-dialog
      class="fmc-confirm-dialog"
      [visible]="visible()"
      [header]="heading()"
      [width]="width()"
      [closable]="!busy()"
      [closeLabel]="closeLabel()"
      [closeTip]="closeTip()"
      [inline]="inline()"
      (closed)="cancelled.emit()"
      (hidden)="hidden.emit()"
    >
      @if (message()) {
        <p class="fmc-confirm-dialog-message">{{ message() }}</p>
      }
      <ng-content />
      @if (error()) {
        <div class="fmc-confirm-dialog-error alert alert-error alert-soft" role="alert">
          <i class="bi bi-exclamation-triangle" aria-hidden="true"></i>
          <span>{{ error() }}</span>
        </div>
      }
      <div fmcDialogActions>
        <button
          type="button"
          class="fmc-confirm-dialog-cancel btn btn-sm btn-outline"
          [attr.fmcDialogInitialFocus]="danger() ? '' : null"
          [disabled]="busy()"
          [fmcTip]="cancelTip()"
          fmcTipPlacement="below"
          (click)="cancelled.emit()"
        >
          {{ cancelLabel() }}
        </button>
        <button
          type="button"
          class="fmc-confirm-dialog-confirm btn btn-sm"
          [class.btn-error]="danger()"
          [class.btn-primary]="!danger()"
          [attr.fmcDialogInitialFocus]="danger() ? null : ''"
          [disabled]="busy()"
          [fmcTip]="confirmTip()"
          fmcTipPlacement="below"
          (click)="confirmed.emit()"
        >
          @if (busy()) {
            <span class="loading loading-spinner loading-sm" aria-hidden="true"></span>
          }
          {{ confirmLabel() }}
        </button>
      </div>
    </fmc-dialog>
  `,
})
export class FmcConfirmDialog {
  // G03: default texts from the token; declared before the inputs that read it
  private readonly texts = inject(FMC_DIALOG_TEXTS);

  readonly visible = input(false, { transform: booleanAttribute });
  /** Titolo della finestra (alias `header`, come le altre finestre; `title` sarebbe anche un attributo nativo che mostra un suggerimento sull'host). */
  readonly heading = input('', { alias: 'header' });
  readonly message = input('');
  readonly confirmLabel = input(this.texts.confirm);
  readonly cancelLabel = input(this.texts.cancel);
  readonly closeLabel = input(this.texts.close);
  /** Suggestions of the buttons (U41); say what confirming does, when the label does not. */
  readonly confirmTip = input(this.texts.confirmTip);
  readonly cancelTip = input(this.texts.cancelTip);
  readonly closeTip = input(this.texts.closeTip);
  /** Azione distruttiva: pulsante `btn-error` e focus iniziale su «Annulla». */
  readonly danger = input(false, { transform: booleanAttribute });
  /** Richiesta in corso: pulsanti spenti e niente chiusura con Esc, X o clic fuori. */
  readonly busy = input(false, { transform: booleanAttribute });
  /** Errore della richiesta, mostrato nella finestra con `role="alert"`; vuoto = nessuno. */
  readonly error = input('');
  readonly width = input('min(460px, 96vw)');
  readonly inline = input(false, { transform: booleanAttribute });

  /** «Conferma»: la pagina esegue l'azione e poi mette `visible` a falso. */
  readonly confirmed = output<void>();
  /** «Annulla», Esc, X o clic fuori: la pagina mette `visible` a falso. */
  readonly cancelled = output<void>();
  /** La finestra è chiusa. */
  readonly hidden = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private wasBusy = false;

  constructor() {
    // Con i pulsanti spenti il focus finisce sul corpo della pagina: finita l'attesa lo si
    // riporta sul pulsante iniziale, così chi usa la tastiera può riprovare o annullare
    afterRenderEffect({
      write: () => {
        const busy = this.busy();
        if (this.wasBusy && !busy && this.visible()) {
          this.host.nativeElement.querySelector<HTMLElement>('[fmcDialogInitialFocus]')?.focus();
        }
        this.wasBusy = busy;
      },
    });
  }
}
