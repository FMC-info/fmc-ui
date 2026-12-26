import {
  afterRenderEffect,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import { FMC_DIALOG_TEXTS } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import { CloseTrigger, decideClose } from './close-guard';

let nextId = 0;

const FOCUSABLE =
  'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), ' +
  'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/**
 * Finestra su `<dialog>` nativo con `showModal()` (U05): il browser tiene il focus dentro e
 * rende inerte il resto della pagina. Aspetto da `modal` di DaisyUI; stili senza incapsulamento
 * (la fila dei pulsanti è contenuto proiettato), tutti sotto `.fmc-dialog`, solo disposizione.
 *
 * - All'apertura il focus va sull'elemento con l'attributo `fmcDialogInitialFocus`, altrimenti
 *   sul primo campo o pulsante del contenuto (non sulla X). Niente `autofocus`: il lint dei
 *   progetti lo vieta.
 * - Esc, la X e (se `closeOnBackdrop`) il clic fuori emettono `closed` con la causa: la pagina
 *   mette `visible` a falso. Con `closable` falso (es. durante un'eliminazione) non fanno niente.
 *   Esc si ferma sul keydown, così il browser non chiude da solo; il `cancel` del browser (es. il
 *   tasto Indietro su Android) segue le stesse regole. Se il browser chiude comunque (un `cancel`
 *   che non si può fermare) e la pagina non mette `visible` a falso, la finestra si riapre.
 * - Quando `visible` diventa falso il focus torna dove era prima dell'apertura, se era rimasto
 *   dentro; `hidden` arriva a finestra chiusa. Se invece la pagina toglie il componente con un
 *   `@if`, il focus lo riporta la pagina.
 * - `inline`: la finestra si disegna aperta dentro la pagina, senza `showModal()` (catalogo
 *   statico, dove non gira JavaScript).
 *
 * `fmcDialogActions` is the button bar of buttons.css; `--fmc-dialog-body-padding` pads the body (U05).
 */
@Component({
  selector: 'fmc-dialog',
  imports: [FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  styles: `
    .fmc-dialog .fmc-dialog-box {
      max-width: none;
      padding: 0;
    }
    .fmc-dialog .fmc-dialog-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 16px 20px 0;
    }
    .fmc-dialog .fmc-dialog-title {
      margin: 0;
      font-size: 1.25rem;
      line-height: 1.4;
    }
    .fmc-dialog .fmc-dialog-close {
      color: inherit;
    }
    /* X03: on touch the X takes 44 px, with the button as it is */
    @media (pointer: coarse) {
      .fmc-dialog .fmc-dialog-close {
        position: relative;
      }
      .fmc-dialog .fmc-dialog-close::after {
        content: '';
        position: absolute;
        top: 50%;
        left: 50%;
        width: max(100%, 44px);
        height: max(100%, 44px);
        transform: translate(-50%, -50%);
      }
    }
    .fmc-dialog .fmc-dialog-body {
      padding: var(--fmc-dialog-body-padding, 16px 20px 20px);
    }
    .fmc-dialog.fmc-dialog-inline {
      position: absolute;
    }
    .fmc-dialog.fmc-dialog-start {
      place-items: stretch start;
    }
    .fmc-dialog.fmc-dialog-start .fmc-dialog-box {
      display: flex;
      flex-direction: column;
      height: 100%;
      max-height: none;
      border-radius: 0;
    }
    .fmc-dialog.fmc-dialog-start .fmc-dialog-body {
      flex: 1;
      overflow-y: auto;
    }
    /* In a panel the body scrolls: nothing shows under the bar */
    .fmc-dialog.fmc-dialog-start .fmc-dialog-body:has([fmcDialogActions], .fmc-form-actions) {
      padding-bottom: 0;
    }
    .fmc-dialog.fmc-dialog-start :is([fmcDialogActions], .fmc-form-actions) {
      margin-bottom: 0;
    }
  `,
  template: `
    <dialog
      #dialog
      class="modal fmc-dialog"
      [class.fmc-dialog-inline]="inline()"
      [class.fmc-dialog-start]="placement() === 'start'"
      [attr.open]="inline() && visible() ? '' : null"
      [attr.aria-labelledby]="titleId"
      (keydown.escape)="onEscape($event)"
      (cancel)="onCancel($event)"
      (close)="onNativeClose()"
    >
      <div class="modal-box fmc-dialog-box" [class]="panelClass()" [style.width]="width()">
        <div class="fmc-dialog-header">
          <h2 class="fmc-dialog-title" [id]="titleId">{{ header() }}</h2>
          @if (closable()) {
            <button
              type="button"
              class="fmc-dialog-close btn btn-ghost btn-sm btn-circle"
              [attr.aria-label]="closeLabel()"
              [fmcTip]="closeTip()"
              (click)="requestClose('close-button')"
            >
              <i class="bi bi-x-lg" aria-hidden="true"></i>
            </button>
          }
        </div>
        <div #body class="fmc-dialog-body">
          @if (visible()) {
            <ng-content />
          }
        </div>
      </div>
      <!-- Lo sfondo: il clic chiude solo se la finestra lo permette, e non sposta il focus -->
      <div
        class="modal-backdrop"
        aria-hidden="true"
        (mousedown)="$event.preventDefault()"
        (click)="requestClose('backdrop')"
      ></div>
    </dialog>
  `,
})
export class FmcDialog {
  // G03: default texts from the token; declared before the inputs that read it
  private readonly texts = inject(FMC_DIALOG_TEXTS);

  readonly visible = input(false, { transform: booleanAttribute });
  readonly header = input('');
  readonly width = input('min(520px, 96vw)');
  /** Falso mentre la finestra è occupata: niente X, Esc e clic fuori non chiudono. */
  readonly closable = input(true, { transform: booleanAttribute });
  readonly closeOnBackdrop = input(true, { transform: booleanAttribute });
  readonly closeLabel = input(this.texts.close);
  /** Suggestion of the X (U41). */
  readonly closeTip = input(this.texts.closeTip);
  readonly inline = input(false, { transform: booleanAttribute });
  /** `start`: pannello sul lato sinistro, alto come lo schermo (fmc-drawer). */
  readonly placement = input<'center' | 'start'>('center');
  /** Classi in più sul riquadro (colori di un pannello, ecc.). */
  readonly panelClass = input('');

  /** L'utente vuole chiudere (Esc, X, clic fuori): la pagina mette `visible` a falso. */
  readonly closed = output<CloseTrigger>();
  /** La finestra si è chiusa. */
  readonly hidden = output<void>();

  protected readonly titleId = `fmc-dialog-title-${nextId++}`;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly body = viewChild.required<ElementRef<HTMLElement>>('body');
  private readonly closedByBrowser = signal(0);
  private pendingBrowserClose = false;
  private opener: HTMLElement | null = null;

  constructor() {
    // Solo nel browser (afterRenderEffect non gira nel prerender), dopo che il contenuto c'è
    afterRenderEffect({
      write: () => {
        this.closedByBrowser();
        if (this.inline()) return;
        const el = this.dialog().nativeElement;
        const browserClose = this.pendingBrowserClose;
        this.pendingBrowserClose = false;
        if (this.visible() && !el.open) this.open(el, browserClose);
        else if (!this.visible() && el.open) this.shut(el);
        else if (browserClose) this.hidden.emit();
      },
    });
  }

  /** Chiede di chiudere come farebbero Esc, la X o il clic fuori, con le stesse regole. */
  requestClose(trigger: CloseTrigger): void {
    const decision = decideClose(trigger, {
      closable: this.closable(),
      closeOnBackdrop: this.closeOnBackdrop(),
      dirty: false,
    });
    if (decision === 'close') this.closed.emit(trigger);
  }

  protected onEscape(event: Event): void {
    if (!this.visible() || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    this.requestClose('escape');
  }

  protected onCancel(event: Event): void {
    event.preventDefault();
    this.requestClose('escape');
  }

  protected onNativeClose(): void {
    if (!this.visible()) {
      this.hidden.emit();
      return;
    }
    // Chiusa dal browser: si chiede come per Esc; il prossimo giro di rendering la riapre se la
    // pagina non ha messo `visible` a falso, altrimenti emette `hidden`
    this.pendingBrowserClose = true;
    this.requestClose('escape');
    this.closedByBrowser.update((n) => n + 1);
  }

  private open(el: HTMLDialogElement, reopening: boolean): void {
    if (!reopening) {
      this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    el.showModal();
    const target =
      el.querySelector<HTMLElement>('[fmcDialogInitialFocus]') ??
      this.body().nativeElement.querySelector<HTMLElement>(FOCUSABLE) ??
      el.querySelector<HTMLElement>(FOCUSABLE);
    target?.focus();
  }

  private shut(el: HTMLDialogElement): void {
    // Il contenuto esce dal DOM prima di close(): il focus che era lì dentro finisce sul body
    const active = document.activeElement;
    const focusInside = el.contains(active) || !active || active === document.body;
    el.close();
    const opener = this.opener;
    this.opener = null;
    if (focusInside && opener?.isConnected) opener.focus();
  }
}
