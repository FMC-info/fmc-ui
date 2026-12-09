import {
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  inject,
  Injector,
  input,
  output,
  signal,
} from '@angular/core';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';

/**
 * Finestra che contiene un form (su p-dialog). A differenza delle finestre di sola conferma:
 * - il clic fuori non la chiude: si perderebbe il lavoro con un clic sbagliato;
 * - Esc e la X la chiudono subito se `dirty` è falso, altrimenti chiedono «Chiudere senza
 *   salvare?» con il focus su «Continua a modificare» (la scelta che non perde niente).
 *
 * La finestra non sa cosa c'è nel form: `dirty` lo dice chi la usa. `cancelled` chiede alla
 * pagina di chiuderla (mettere `visible` a falso); `hidden` arriva a finestra sparita, per
 * riportare il focus al pulsante che l'ha aperta. Dopo un salvataggio la pagina chiude da sé
 * mettendo `visible` a falso, senza conferma. I testi sono input con il default in italiano.
 */
@Component({
  selector: 'fmc-form-dialog',
  imports: [Dialog, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Solo disposizione: colori e caratteri vengono dal tema di PrimeNG
  styles: `
    .fmc-form-dialog-header {
      display: flex;
      flex: 1;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .fmc-form-dialog-message {
      margin: 0 0 20px;
    }
    .fmc-form-dialog-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 8px;
    }
  `,
  template: `
    <p-dialog
      [visible]="visible()"
      (onHide)="hidden.emit()"
      [header]="heading()"
      [modal]="true"
      [closable]="false"
      [closeOnEscape]="false"
      [dismissableMask]="false"
      [draggable]="false"
      [resizable]="false"
      [focusOnShow]="false"
      [style]="{ width: width() }"
      styleClass="fmc-form-dialog"
    >
      <ng-template #header let-labelledBy="ariaLabelledBy">
        <div class="fmc-form-dialog-header">
          <span [id]="labelledBy" class="p-dialog-title">{{ heading() }}</span>
          <p-button
            type="button"
            class="fmc-form-dialog-close"
            severity="secondary"
            [text]="true"
            [rounded]="true"
            [ariaLabel]="closeLabel()"
            (onClick)="requestClose()"
          >
            <i class="bi bi-x-lg" aria-hidden="true"></i>
          </p-button>
        </div>
      </ng-template>
      <ng-content />
    </p-dialog>

    <!-- Conferma: finestra di sola conferma, si chiude anche con il clic fuori (= continua) -->
    <p-dialog
      [visible]="asking()"
      (visibleChange)="$event || keepEditing()"
      [header]="discardTitle()"
      [modal]="true"
      [closable]="false"
      [closeOnEscape]="false"
      [dismissableMask]="true"
      [draggable]="false"
      [resizable]="false"
      [focusOnShow]="false"
      [style]="{ width: 'min(440px, 92vw)' }"
      styleClass="fmc-form-dialog-confirm"
    >
      <p class="fmc-form-dialog-message">{{ discardMessage() }}</p>
      <div class="fmc-form-dialog-actions">
        <p-button
          type="button"
          class="fmc-form-dialog-keep"
          severity="secondary"
          [outlined]="true"
          [label]="keepLabel()"
          (onClick)="keepEditing()"
        />
        <p-button
          type="button"
          class="fmc-form-dialog-discard"
          severity="danger"
          [label]="discardLabel()"
          (onClick)="discard()"
        />
      </div>
    </p-dialog>
  `,
})
export class FmcFormDialog {
  readonly visible = input(false, { transform: booleanAttribute });
  // Nel template `#header` è il modello di p-dialog: l'input si chiama `header` solo fuori
  readonly heading = input('', { alias: 'header' });
  /** Il form ha modifiche non salvate: chiudere con Esc o con la X chiede conferma. */
  readonly dirty = input(false, { transform: booleanAttribute });
  readonly width = input('min(960px, 96vw)');
  readonly closeLabel = input('Chiudi');
  readonly discardTitle = input('Chiudere senza salvare?');
  readonly discardMessage = input('Le modifiche non salvate andranno perse.');
  readonly discardLabel = input('Chiudi senza salvare');
  readonly keepLabel = input('Continua a modificare');

  /** L'utente vuole chiudere senza salvare (con o senza conferma): la pagina mette `visible` a falso. */
  readonly cancelled = output<void>();
  /** La finestra è sparita: il momento di riportare il focus. */
  readonly hidden = output<void>();

  protected readonly asking = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  // Dove era il focus prima della conferma: «Continua a modificare» lo riporta lì
  private returnFocus: HTMLElement | null = null;

  // p-dialog non permette di fermare la sua chiusura con Esc: la gestisce questa finestra
  @HostListener('document:keydown.escape', ['$event'])
  protected onEscape(event: Event): void {
    if (!this.visible() || event.defaultPrevented) return;
    event.preventDefault();
    if (this.asking()) this.keepEditing();
    else this.requestClose();
  }

  // Il clic sullo sfondo non chiude e non deve nemmeno togliere il focus dal form: il browser
  // lo darebbe al primo antenato con tabindex (es. il <main> della pagina) e si scriverebbe nel vuoto
  @HostListener('mousedown', ['$event'])
  protected onMaskMouseDown(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.classList.contains('p-dialog-mask')) event.preventDefault();
  }

  /** Esc o X: chiude subito se non c'è niente da perdere, altrimenti chiede. */
  requestClose(): void {
    if (!this.dirty()) {
      this.cancelled.emit();
      return;
    }
    this.returnFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.asking.set(true);
    afterNextRender(() => this.focusIn('.fmc-form-dialog-keep button'), {
      injector: this.injector,
    });
  }

  protected keepEditing(): void {
    if (!this.asking()) return;
    this.asking.set(false);
    const target = this.returnFocus;
    this.returnFocus = null;
    afterNextRender(
      () => {
        if (target?.isConnected) target.focus();
      },
      { injector: this.injector },
    );
  }

  protected discard(): void {
    this.asking.set(false);
    this.returnFocus = null;
    this.cancelled.emit();
  }

  private focusIn(selector: string): void {
    // p-dialog disegna la finestra dentro questo componente (appendTo non impostato)
    this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus();
  }
}
