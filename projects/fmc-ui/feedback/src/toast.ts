import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  inject,
  Injectable,
  input,
  signal,
} from '@angular/core';
import { FMC_TOAST_TEXTS } from '@fmc/ui/texts';

/**
 * Toast con l'esito delle operazioni (U10), senza PrimeNG. `FmcToastService.add()` ha la stessa
 * forma della chiamata di `MessageService` di PrimeNG (`severity`, `summary`, `detail`, `life`),
 * così i progetti cambiano solo l'import. `fmc-toast` va messo una volta nel layout; colori dai
 * token di stato del sito (`--brand-success-bg`, `-text`, `-border`, e così info, warning, error).
 *
 * Il contenitore ha `role="status"` ed esiste sempre, anche vuoto: il lettore di schermo annuncia
 * i messaggi quando compaiono; un errore ha anche `role="alert"`. Ognuno sparisce dopo `life`
 * millisecondi (4000 se manca; 0 lo lascia finché non si chiude con la X); con il mouse o il
 * focus sopra i messaggi la scadenza si ferma e riparte da capo quando escono (WCAG 2.2.1).
 *
 * Il contenitore è `position: fixed` fuori dal top layer: un toast mandato mentre una finestra
 * modale (`<dialog>` con `showModal()`) è aperta resterebbe sotto e non verrebbe annunciato.
 * Si mandano a finestra chiusa (come l'esito di un salvataggio); gli errori di un form restano
 * sul form.
 *
 * Il nome della X viene da `FMC_TOAST_TEXTS` (default in inglese, tradotto dal progetto con il
 * token); `closeLabel` lo cambia per un contenitore solo.
 */

export type FmcToastSeverity = 'success' | 'info' | 'warn' | 'error';

export interface FmcToastMessage {
  severity: FmcToastSeverity;
  summary: string;
  detail?: string;
  life?: number;
}

export interface FmcToastItem extends FmcToastMessage {
  readonly id: number;
}

const DEFAULT_LIFE = 4000;

@Injectable({ providedIn: 'root' })
export class FmcToastService {
  private readonly items = signal<readonly FmcToastItem[]>([]);
  readonly messages = this.items.asReadonly();
  private nextId = 0;
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();

  private paused = false;

  add(message: FmcToastMessage): void {
    const item: FmcToastItem = { ...message, id: this.nextId++ };
    this.items.update((list) => [...list, item]);
    if (!this.paused) this.schedule(item);
  }

  /** Ferma le scadenze (mouse o focus sui messaggi). */
  pause(): void {
    this.paused = true;
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }

  /** Fa ripartire da capo le scadenze dei messaggi ancora visibili. */
  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    for (const item of this.items()) this.schedule(item);
  }

  remove(id: number): void {
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
    this.items.update((list) => list.filter((m) => m.id !== id));
  }

  clear(): void {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
    this.items.set([]);
  }

  private schedule(item: FmcToastItem): void {
    const life = item.life ?? DEFAULT_LIFE;
    if (life <= 0) return;
    const timer = setTimeout(() => this.remove(item.id), life);
    this.timers.set(item.id, timer);
  }
}

const ICONS: Record<FmcToastSeverity, string> = {
  success: 'bi-check-circle',
  info: 'bi-info-circle',
  warn: 'bi-exclamation-triangle',
  error: 'bi-x-circle',
};

// Nome dei token del sito per ogni gravità (warn → warning)
const TOKENS: Record<FmcToastSeverity, string> = {
  success: 'success',
  info: 'info',
  warn: 'warning',
  error: 'error',
};

@Component({
  selector: 'fmc-toast',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .fmc-toast {
      position: fixed;
      right: 16px;
      z-index: 60;
      display: flex;
      flex-direction: column;
      gap: 8px;
      width: min(360px, calc(100vw - 32px));
    }
    .fmc-toast.fmc-toast-inline {
      position: static;
    }
    .fmc-toast-item {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 12px 14px;
      border: 1px solid var(--fmc-toast-border);
      border-radius: 8px;
      background: var(--fmc-toast-bg);
      color: var(--fmc-toast-text);
      box-shadow: 0 4px 12px color-mix(in srgb, var(--fmc-toast-text) 15%, transparent);
    }
    .fmc-toast-item > i {
      font-size: 1.125rem;
      line-height: 1.4;
    }
    .fmc-toast-text {
      flex: 1;
      min-width: 0;
    }
    .fmc-toast-summary {
      margin: 0;
      font-weight: 600;
    }
    .fmc-toast-detail {
      margin: 2px 0 0;
    }
    .fmc-toast-close {
      display: flex;
      flex: none;
      align-items: center;
      justify-content: center;
      min-width: 24px;
      min-height: 24px;
      border: 0;
      padding: 2px;
      background: none;
      color: inherit;
      cursor: pointer;
    }
  `,
  template: `
    <div
      class="fmc-toast"
      [class.fmc-toast-inline]="inline()"
      role="status"
      aria-live="polite"
      [style.top]="top()"
      (mouseenter)="hold('mouse', true)"
      (mouseleave)="hold('mouse', false)"
      (focusin)="hold('focus', true)"
      (focusout)="leaveFocus($event)"
    >
      @for (m of toasts.messages(); track m.id) {
        <div
          class="fmc-toast-item"
          [class]="'fmc-toast-' + m.severity"
          [attr.role]="m.severity === 'error' ? 'alert' : null"
          [style.--fmc-toast-bg]="token(m, 'bg')"
          [style.--fmc-toast-text]="token(m, 'text')"
          [style.--fmc-toast-border]="token(m, 'border')"
        >
          <i class="bi" [class]="icon(m)" aria-hidden="true"></i>
          <div class="fmc-toast-text">
            <p class="fmc-toast-summary">{{ m.summary }}</p>
            @if (m.detail) {
              <p class="fmc-toast-detail">{{ m.detail }}</p>
            }
          </div>
          <button
            type="button"
            class="fmc-toast-close"
            [attr.aria-label]="closeLabel()"
            (click)="close(m.id)"
          >
            <i class="bi bi-x-lg" aria-hidden="true"></i>
          </button>
        </div>
      }
    </div>
  `,
})
export class FmcToast {
  // Dichiarato prima degli input: il suo valore è il default di `closeLabel`
  private readonly texts = inject(FMC_TOAST_TEXTS);

  /** Distanza dall'alto (es. sotto una barra fissa). */
  readonly top = input('16px');
  readonly closeLabel = input(this.texts.close);
  /** Nella pagina invece che fisso in alto a destra (catalogo statico). */
  readonly inline = input(false, { transform: booleanAttribute });

  protected readonly toasts = inject(FmcToastService);
  private readonly holding = { mouse: false, focus: false };

  protected hold(by: 'mouse' | 'focus', on: boolean): void {
    this.holding[by] = on;
    if (this.holding.mouse || this.holding.focus) this.toasts.pause();
    else this.toasts.resume();
  }

  // La X sparisce con il messaggio senza un focusout: il focus non è più qui
  protected close(id: number): void {
    this.toasts.remove(id);
    this.hold('focus', false);
  }

  // Il focus che passa da una X all'altra resta nei messaggi: la scadenza non riparte
  protected leaveFocus(event: FocusEvent): void {
    const next = event.relatedTarget;
    const inside = next instanceof Node && (event.currentTarget as HTMLElement).contains(next);
    if (!inside) this.hold('focus', false);
  }

  protected icon(m: FmcToastItem): string {
    return ICONS[m.severity];
  }

  protected token(m: FmcToastItem, part: 'bg' | 'text' | 'border'): string {
    return `var(--brand-${TOKENS[m.severity]}-${part})`;
  }
}
