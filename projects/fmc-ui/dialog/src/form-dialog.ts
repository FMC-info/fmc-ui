import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
} from '@angular/core';
import { FMC_DIALOG_TEXTS } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import { CloseGuard, CloseTrigger } from './close-guard';
import { FmcDialog } from './dialog';

/**
 * Finestra che contiene un form, su `fmc-dialog`. A differenza delle finestre di sola conferma:
 * - il clic fuori non la chiude: si perderebbe il lavoro con un clic sbagliato;
 * - Esc, la X e «Annulla» (`requestClose('cancel-button')`, da chiamare dal pulsante del form)
 *   la chiudono subito se `dirty` è falso, altrimenti chiedono «Chiudere senza salvare?» con il
 *   focus su «Continua a modificare» (la scelta che non perde niente).
 *
 * Le regole stanno in `CloseGuard` (close-guard.ts), provate senza DOM. La finestra non sa cosa
 * c'è nel form: `dirty` lo dice chi la usa. `cancelled` chiede alla pagina di chiuderla (mettere
 * `visible` a falso); `hidden` arriva a finestra chiusa, per riportare il focus al pulsante che
 * l'ha aperta. Dopo un salvataggio la pagina chiude da sé mettendo `visible` a falso, senza
 * conferma.
 */
@Component({
  selector: 'fmc-form-dialog',
  imports: [FmcDialog, FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fmc-dialog
      class="fmc-form-dialog"
      [visible]="visible()"
      [header]="heading()"
      [width]="width()"
      [closeOnBackdrop]="false"
      [closeLabel]="closeLabel()"
      [closeTip]="closeTip()"
      [inline]="inline()"
      (closed)="requestClose($event)"
      (hidden)="onHidden()"
    >
      <ng-content />
    </fmc-dialog>

    <!-- Conferma: finestra di sola conferma; Esc, X e clic fuori vogliono dire «continua» -->
    <fmc-dialog
      class="fmc-form-dialog-confirm"
      [visible]="guard.asking()"
      [header]="discardTitle()"
      width="min(440px, 92vw)"
      [closeLabel]="keepLabel()"
      [closeTip]="keepTip()"
      (closed)="keepEditing()"
    >
      <p class="fmc-form-dialog-message">{{ discardMessage() }}</p>
      <div fmcDialogActions>
        <button
          type="button"
          class="fmc-form-dialog-keep btn btn-sm btn-outline"
          fmcDialogInitialFocus
          [fmcTip]="keepTip()"
          fmcTipPlacement="below"
          (click)="keepEditing()"
        >
          {{ keepLabel() }}
        </button>
        <button
          type="button"
          class="fmc-form-dialog-discard btn btn-sm btn-error"
          [fmcTip]="discardTip()"
          fmcTipPlacement="below"
          (click)="discard()"
        >
          {{ discardLabel() }}
        </button>
      </div>
    </fmc-dialog>
  `,
})
export class FmcFormDialog {
  // G03: default texts from the token; declared before the inputs that read it
  private readonly texts = inject(FMC_DIALOG_TEXTS);

  readonly visible = input(false, { transform: booleanAttribute });
  readonly heading = input('', { alias: 'header' });
  /** Il form ha modifiche non salvate: chiudere con Esc, X o «Annulla» chiede conferma. */
  readonly dirty = input(false, { transform: booleanAttribute });
  readonly width = input('min(960px, 96vw)');
  readonly inline = input(false, { transform: booleanAttribute });
  readonly closeLabel = input(this.texts.close);
  readonly discardTitle = input(this.texts.discardTitle);
  readonly discardMessage = input(this.texts.discardMessage);
  readonly discardLabel = input(this.texts.discard);
  readonly keepLabel = input(this.texts.keep);
  /** Suggestions of the X and of the two buttons of the question (U41). */
  readonly closeTip = input(this.texts.closeTip);
  readonly discardTip = input(this.texts.discardTip);
  readonly keepTip = input(this.texts.keepTip);

  /** L'utente vuole chiudere senza salvare (con o senza conferma): la pagina mette `visible` a falso. */
  readonly cancelled = output<void>();
  /** La finestra è chiusa: il momento di riportare il focus. */
  readonly hidden = output<void>();

  protected readonly guard = new CloseGuard();

  /** Esc, X o «Annulla»: chiude subito se non c'è niente da perdere, altrimenti chiede. */
  requestClose(trigger: CloseTrigger = 'cancel-button'): void {
    const closeNow = this.guard.request(trigger, {
      closable: true,
      closeOnBackdrop: false,
      dirty: this.dirty(),
    });
    if (closeNow) this.cancelled.emit();
  }

  protected keepEditing(): void {
    // La conferma si chiude e il focus torna dove era nel form (lo fa fmc-dialog)
    this.guard.keep();
  }

  protected discard(): void {
    this.guard.discard();
    this.cancelled.emit();
  }

  // Chiusa dalla pagina mentre la domanda era aperta: la domanda non deve restare né ricomparire
  protected onHidden(): void {
    this.guard.keep();
    this.hidden.emit();
  }
}
