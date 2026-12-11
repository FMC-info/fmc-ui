import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';

/** Attesa prima di chiudere quando il puntatore esce: il tempo di passare dal pallino al fumetto. */
export const FMC_FIELD_TIP_CLOSE_MS = 150;

/**
 * Pallino «?» accanto all'etichetta, fuori dal <label> (un clic non sposta il focus nel campo),
 * con il fumetto sopra. Il testo del fumetto ha `tipId` e il campo lo cita in aria-describedby:
 * il lettore di schermo lo legge con il campo anche a fumetto chiuso.
 *
 * Si apre con il puntatore sopra, con il focus da tastiera e con il tocco; si chiude con Esc
 * (anche se il focus è nel campo), uscendo con il puntatore o il focus, o toccando di nuovo il
 * pallino. Il fumetto resta aperto con il puntatore sopra (WCAG 1.4.13, contenuto al passaggio:
 * richiudibile, raggiungibile col puntatore, persistente).
 * Il fumetto è posizionato rispetto alla riga dell'etichetta (il genitore con position:relative),
 * così non esce dal campo; la freccia va sopra il pallino (`--fmc-tip-x`).
 */
@Component({
  selector: 'fmc-field-tip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'fmc-field-tip',
    '(document:keydown.escape)': 'dismiss($event)',
  },
  template: `
    <button
      #button
      type="button"
      class="fmc-field-tip-button"
      [attr.aria-label]="buttonLabel()"
      [attr.aria-expanded]="shown()"
      (mouseenter)="enter('hover')"
      (mouseleave)="leave('hover')"
      (focus)="enter('focus')"
      (blur)="leave('focus')"
      (pointerdown)="wasShown = shown()"
      (click)="toggle()"
    >
      <span class="fmc-field-tip-dot" aria-hidden="true">?</span>
    </button>
    <span
      class="fmc-field-tip-bubble"
      role="tooltip"
      [id]="tipId()"
      [class.fmc-field-tip-open]="shown()"
      [style.--fmc-tip-x.px]="arrowX()"
      (mouseenter)="enter('hover')"
      (mouseleave)="leave('hover')"
      >{{ text() }}</span
    >
  `,
})
export class FmcFieldTip {
  readonly tipId = input.required<string>();
  readonly text = input.required<string>();
  /** Nome del pallino per i lettori di schermo (es. «More information about Email»). */
  readonly buttonLabel = input.required<string>();

  private readonly button = viewChild.required<ElementRef<HTMLButtonElement>>('button');
  private readonly hovered = signal(false);
  private readonly focused = signal(false);
  /** Chiuso con Esc o con un secondo tocco: resta chiuso fino al prossimo passaggio o focus. */
  private readonly dismissed = signal(false);
  protected readonly arrowX = signal(0);
  protected readonly shown = computed(
    () => (this.hovered() || this.focused()) && !this.dismissed(),
  );
  protected wasShown = false;
  private closeTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.closeTimer));
  }

  protected enter(source: 'hover' | 'focus'): void {
    clearTimeout(this.closeTimer);
    if (!this.shown()) {
      this.dismissed.set(false);
      // centro del pallino rispetto alla riga dell'etichetta, per la freccia
      const el = this.button().nativeElement;
      this.arrowX.set(el.offsetLeft + el.offsetWidth / 2);
    }
    (source === 'hover' ? this.hovered : this.focused).set(true);
  }

  protected leave(source: 'hover' | 'focus'): void {
    if (source === 'focus') {
      this.focused.set(false);
      return;
    }
    clearTimeout(this.closeTimer);
    this.closeTimer = setTimeout(() => this.hovered.set(false), FMC_FIELD_TIP_CLOSE_MS);
  }

  /** Tocco o clic: apre se era chiuso, chiude se era già aperto prima del tocco. */
  protected toggle(): void {
    if (this.wasShown) {
      this.dismissed.set(true);
    } else {
      this.dismissed.set(false);
      this.focused.set(true);
    }
    this.wasShown = false;
  }

  /** Esc chiude solo il fumetto: dentro una finestra, la finestra resta aperta. */
  protected dismiss(event: Event): void {
    if (!this.shown()) return;
    this.dismissed.set(true);
    event.preventDefault();
  }
}
