import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';

/** Attesa prima di chiudere quando il puntatore esce: il tempo di passare dal pallino al fumetto. */
export const FMC_FIELD_TIP_CLOSE_MS = 150;

/** Larghezza massima del fumetto, in pixel (la stessa del foglio form.css). */
const BUBBLE_MAX_WIDTH = 280;
/** Distanza minima del fumetto dal bordo dell'area visibile. */
const EDGE = 8;

/**
 * Pallino «?» accanto all'etichetta, fuori dal <label> (un clic non sposta il focus nel campo),
 * con il fumetto sopra. Il testo del fumetto ha `tipId` e il campo lo cita in aria-describedby:
 * il lettore di schermo lo legge con il campo anche a fumetto chiuso (il fumetto sta sempre nel
 * DOM). Più testi (tooltip e aiuto lungo) arrivano già uniti con un a capo.
 *
 * Si apre con il puntatore sopra, con il focus da tastiera e con il tocco; si chiude con Esc
 * (anche se il focus è nel campo, e dentro una finestra chiude solo il fumetto), uscendo con il
 * puntatore o il focus, toccando di nuovo il pallino o toccando fuori. Il fumetto resta aperto con
 * il puntatore sopra (WCAG 1.4.13, contenuto al passaggio: richiudibile, raggiungibile col
 * puntatore, persistente).
 * Il fumetto è posizionato rispetto alla riga dell'etichetta (il genitore con position:relative);
 * all'apertura, nel browser, si misura: lo si sposta dentro l'area visibile del contenitore che
 * scorre (o dello schermo), lo si restringe se quell'area è stretta e lo si apre sotto se sopra
 * non c'è posto (una finestra con lo scorrimento taglierebbe il fumetto del primo campo).
 * La freccia va sopra il pallino (`--fmc-tip-x`).
 */
@Component({
  selector: 'fmc-field-tip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'fmc-field-tip' },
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
      (pointerdown)="pointerDown($event)"
      (click)="toggle()"
    >
      <span class="fmc-field-tip-dot" aria-hidden="true">?</span>
    </button>
    <span
      #bubble
      class="fmc-field-tip-bubble"
      role="tooltip"
      [id]="tipId()"
      [class.fmc-field-tip-open]="shown()"
      [class.fmc-field-tip-below]="below()"
      [style.--fmc-tip-x.px]="arrowX()"
      [style.translate]="shift() ? shift() + 'px' : null"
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
  private readonly bubble = viewChild.required<ElementRef<HTMLElement>>('bubble');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly doc = inject(DOCUMENT);
  private readonly hovered = signal(false);
  private readonly focused = signal(false);
  /** Chiuso con Esc o con un secondo tocco: resta chiuso fino al prossimo passaggio o focus. */
  private readonly dismissed = signal(false);
  protected readonly arrowX = signal(0);
  /** Spostamento orizzontale per tenere il fumetto nell'area visibile. */
  protected readonly shift = signal(0);
  /** Fumetto aperto sotto il pallino: sopra non c'è posto. */
  protected readonly below = signal(false);
  protected readonly shown = computed(
    () => (this.hovered() || this.focused()) && !this.dismissed(),
  );
  private anchorX = 0;
  private wasShown = false;
  private pointerType = '';
  private closeTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    // Esc ascoltato in cattura sul documento, solo a fumetto aperto: arriva prima del <dialog>
    // intorno (fmc-dialog chiude su keydown.escape), che vedendolo già gestito resta aperto.
    // Un tocco fuori lo chiude anche dove il browser non manda `mouseleave` (iOS)
    const onKey = (event: KeyboardEvent) => this.dismiss(event);
    const onPointer = (event: Event) => this.outside(event);
    effect((onCleanup) => {
      if (!this.shown()) return;
      this.doc.addEventListener('keydown', onKey, true);
      this.doc.addEventListener('pointerdown', onPointer, true);
      onCleanup(() => {
        this.doc.removeEventListener('keydown', onKey, true);
        this.doc.removeEventListener('pointerdown', onPointer, true);
      });
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.closeTimer));
  }

  protected enter(source: 'hover' | 'focus'): void {
    clearTimeout(this.closeTimer);
    if (!this.shown()) {
      this.dismissed.set(false);
      // centro del pallino rispetto alla riga dell'etichetta, per la freccia
      const el = this.button().nativeElement;
      this.anchorX = el.offsetLeft + el.offsetWidth / 2;
      this.arrowX.set(this.anchorX);
      this.shift.set(0);
      this.below.set(false);
      this.bubble().nativeElement.style.maxWidth = '';
      afterNextRender(() => this.place(), { injector: this.injector });
    }
    (source === 'hover' ? this.hovered : this.focused).set(true);
  }

  /**
   * Con il fumetto già visibile (nella posizione di partenza: sopra, senza spostamento) lo porta
   * dentro l'area visibile. Nel browser soltanto, dopo il disegno.
   */
  private place(): void {
    if (!this.shown()) return;
    const bubble = this.bubble().nativeElement;
    const area = this.visibleArea();
    const room = area.right - area.left - 2 * EDGE;
    if (room > 0 && room < BUBBLE_MAX_WIDTH) bubble.style.maxWidth = `${room}px`;
    const box = bubble.getBoundingClientRect();
    // Senza disegno (prerender, test) non c'è niente da misurare
    if (!box.width && !box.height) return;
    let dx = 0;
    if (box.right > area.right - EDGE) dx = area.right - EDGE - box.right;
    if (box.left + dx < area.left + EDGE) dx = area.left + EDGE - box.left;
    this.shift.set(Math.round(dx));
    // La freccia resta sopra il pallino, ma dentro il fumetto (non sul suo angolo)
    const arrow = Math.min(Math.max(this.anchorX - dx, 14), Math.max(box.width - 14, 14));
    this.arrowX.set(arrow);
    // Sopra se ci sta; altrimenti dove c'è più spazio, misurato dal pallino
    const dotBox = this.button().nativeElement.getBoundingClientRect();
    const above = dotBox.top - area.top;
    const under = area.bottom - dotBox.bottom;
    this.below.set(box.top < area.top + EDGE && under > above);
  }

  /**
   * L'area dove il fumetto si vede: quella del primo genitore che scorre o taglia (una finestra,
   * un pannello), altrimenti lo schermo. Mai più larga dello schermo.
   */
  private visibleArea(): { top: number; bottom: number; left: number; right: number } {
    const view = this.doc.defaultView;
    const area = {
      top: 0,
      bottom: view?.innerHeight || Infinity,
      left: 0,
      right: view?.innerWidth || Infinity,
    };
    for (
      let node = this.host.nativeElement.parentElement;
      node && node !== this.doc.body && view;
      node = node.parentElement
    ) {
      const { overflowX, overflowY } = view.getComputedStyle(node);
      if (/(auto|scroll|hidden|clip)/.test(overflowX + overflowY)) {
        const box = node.getBoundingClientRect();
        area.top = Math.max(area.top, box.top);
        area.bottom = Math.min(area.bottom, box.bottom);
        area.left = Math.max(area.left, box.left);
        area.right = Math.min(area.right, box.right);
        break;
      }
    }
    return area;
  }

  protected leave(source: 'hover' | 'focus'): void {
    if (source === 'focus') {
      this.focused.set(false);
      return;
    }
    clearTimeout(this.closeTimer);
    this.closeTimer = setTimeout(() => this.hovered.set(false), FMC_FIELD_TIP_CLOSE_MS);
  }

  protected pointerDown(event: PointerEvent): void {
    this.wasShown = this.shown();
    this.pointerType = event.pointerType ?? '';
  }

  /**
   * Tocco: apre se era chiuso, chiude se era già aperto prima del tocco. Mouse (aperto già dal
   * passaggio) e tastiera: il clic lo tiene aperto, si chiude uscendo o con Esc.
   */
  protected toggle(): void {
    const touch = this.pointerType === 'touch' || this.pointerType === 'pen';
    if (touch && this.wasShown) {
      this.dismissed.set(true);
    } else {
      // Non basta accendere `focused`: dove un clic non dà il focus al pulsante (Safari) nessuno
      // avrebbe misurato la posizione del fumetto e della freccia
      this.enter('focus');
    }
    this.wasShown = false;
    this.pointerType = '';
  }

  /** Esc chiude solo il fumetto: dentro una finestra, la finestra resta aperta. */
  private dismiss(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || !this.shown()) return;
    this.dismissed.set(true);
    event.preventDefault();
  }

  /** Tocco o clic fuori dal pallino e dal fumetto: si chiude (il campo in cui si tocca prende il focus). */
  private outside(event: Event): void {
    if (this.host.nativeElement.contains(event.target as Node | null)) return;
    clearTimeout(this.closeTimer);
    this.hovered.set(false);
    this.focused.set(false);
  }
}
