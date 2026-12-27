import {
  afterRenderEffect,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  Injectable,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { FMC_TOAST_TEXTS } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import { FMC_SEVERITY_ICONS, type FmcToastSeverity } from './severity';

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
 * With messages the box is a `popover="manual"`, so it is above modal windows, also those opened
 * after it; inside a modal window it is inert (to be read, not clicked). The live region stands
 * outside the popover, to be there also while it is closed. Without the Popover API the box stays
 * `position: fixed` as it was.
 */

export interface FmcToastMessage {
  severity: FmcToastSeverity;
  summary: string;
  detail?: string;
  life?: number;
  /**
   * `false`: only visual, for words that something else announces (`fmc-message`). The toast is
   * then out of the accessibility tree and its X out of the Tab order, so give it a `life`.
   */
  announce?: boolean;
}

/** Where the box stands across the page. */
export type FmcToastAlign = 'start' | 'center' | 'end';

export interface FmcToastItem extends FmcToastMessage {
  readonly id: number;
}

const DEFAULT_LIFE = 4000;

@Injectable({ providedIn: 'root' })
export class FmcToastService {
  private readonly texts = inject(FMC_TOAST_TEXTS);
  private readonly items = signal<readonly FmcToastItem[]>([]);
  readonly messages = this.items.asReadonly();
  private nextId = 0;
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();

  private paused = false;
  // How many times `clear()` has run: what a `mark()` remembers
  private clears = 0;
  // The last `clear()` after which a dropped error has been told
  private toldAfter = 0;

  /**
   * Taken as a request leaves and given back with its outcome: after a `clear()` in between (a
   * logout) the message is not shown, since it may name a record of who was there before. An error
   * is still told, once and with no word of the message.
   */
  mark(): number {
    return this.clears;
  }

  add(message: FmcToastMessage, since?: number): void {
    if (since !== undefined && since !== this.clears) {
      if (message.severity !== 'error' || this.toldAfter === this.clears) return;
      this.toldAfter = this.clears;
      message = { severity: 'error', summary: this.texts.failedAfterClear, life: 0 };
    }
    const item: FmcToastItem = { ...message, id: this.nextId++ };
    this.items.update((list) => [...list, item]);
    if (!this.paused) this.schedule(item);
  }

  /**
   * The outcome of something about a record, told where its page no longer is: the name goes before
   * the `summary`. An error or a warning stays until closed, unless `life` says otherwise.
   */
  addForRecord(name: string, message: FmcToastMessage, since?: number): void {
    const summary = name
      ? this.texts.recordOutcome.replace(/\{(name|outcome)\}/g, (_, key) =>
          key === 'name' ? name : message.summary,
        )
      : message.summary;
    const stays = message.severity === 'error' || message.severity === 'warn';
    this.add({ ...message, summary, life: message.life ?? (stays ? 0 : undefined) }, since);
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

  /**
   * Takes every message away: the site calls it at a wanted logout, never when the session expires,
   * since a toast can name a record. It also drops the outcomes still to come of the requests marked
   * before, but for the unnamed one of a failure.
   */
  clear(): void {
    this.clears++;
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

// Nome dei token del sito per ogni gravità (warn → warning)
const TOKENS: Record<FmcToastSeverity, string> = {
  success: 'success',
  info: 'info',
  warn: 'warning',
  error: 'error',
};

@Component({
  selector: 'fmc-toast',
  imports: [FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* The second half undoes the style the browser gives to [popover] */
    .fmc-toast {
      position: fixed;
      inset: auto;
      right: var(--fmc-toast-gutter, 16px);
      z-index: 60;
      flex-direction: column;
      gap: 8px;
      width: min(360px, calc(100vw - 2 * var(--fmc-toast-gutter, 16px)));
      height: fit-content;
      margin: 0;
      border: 0;
      padding: 0;
      overflow: visible;
      background: transparent;
      color: inherit;
    }
    .fmc-toast.fmc-toast-start {
      right: auto;
      left: var(--fmc-toast-gutter, 16px);
    }
    /* A fixed width between two equal sides: the automatic margins centre it */
    .fmc-toast.fmc-toast-center {
      right: var(--fmc-toast-gutter, 16px);
      left: var(--fmc-toast-gutter, 16px);
      margin-inline: auto;
    }
    /* Two rules: a browser that does not know the second selector keeps the first */
    .fmc-toast:not([popover]) {
      display: flex;
    }
    .fmc-toast:popover-open {
      display: flex;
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
    /* X03: on touch the X takes 44 px, with the button as it is */
    @media (pointer: coarse) {
      .fmc-toast-close {
        position: relative;
      }
      .fmc-toast-close::after {
        content: '';
        position: absolute;
        top: 50%;
        left: 50%;
        width: max(100%, 44px);
        height: max(100%, 44px);
        transform: translate(-50%, -50%);
      }
    }
  `,
  template: `
    <div class="fmc-toast-region" role="status" aria-live="polite">
      <div
        #box
        class="fmc-toast"
        [class.fmc-toast-inline]="inline()"
        [class.fmc-toast-start]="align() === 'start'"
        [class.fmc-toast-center]="align() === 'center'"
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
            [attr.role]="m.severity === 'error' && m.announce !== false ? 'alert' : null"
            [attr.aria-hidden]="m.announce === false ? 'true' : null"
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
              [attr.tabindex]="m.announce === false ? -1 : null"
              [fmcTip]="closeTip()"
              (mousedown)="keepFocusOut($event, m)"
              (click)="close(m.id)"
            >
              <i class="bi bi-x-lg" aria-hidden="true"></i>
            </button>
          </div>
        }
      </div>
    </div>
  `,
})
export class FmcToast {
  // G03: default texts from the token; declared before the inputs that read it
  private readonly texts = inject(FMC_TOAST_TEXTS);

  /** Distanza dall'alto (es. sotto una barra fissa). */
  readonly top = input('16px');
  /** Across the page; the distance from the sides is `--fmc-toast-gutter` (16px). */
  readonly align = input<FmcToastAlign>('end');
  readonly closeLabel = input(this.texts.close);
  /** Suggestion of the X (U41). */
  readonly closeTip = input(this.texts.closeTip);
  /** Nella pagina invece che fisso in alto a destra (catalogo statico). */
  readonly inline = input(false, { transform: booleanAttribute });

  protected readonly toasts = inject(FmcToastService);
  private readonly holding = { mouse: false, focus: false };
  private readonly box = viewChild.required<ElementRef<HTMLElement>>('box');
  private raised = false;
  private windows: MutationObserver | null = null;

  constructor() {
    // Browser only (afterRenderEffect does not run while prerendering)
    afterRenderEffect({
      write: () => {
        const box = this.box().nativeElement;
        const inline = this.inline();
        const shown = this.toasts.messages().length > 0;
        if (typeof box.showPopover !== 'function') return;
        if (inline) {
          this.lower(box);
          box.removeAttribute('popover');
          return;
        }
        box.setAttribute('popover', 'manual');
        if (shown) this.raise(box);
        else this.lower(box);
      },
    });
    inject(DestroyRef).onDestroy(() => this.windows?.disconnect());
  }

  private raise(box: HTMLElement): void {
    // A browser refuses to show a popover that is not in the page
    if (this.raised || !box.isConnected) return;
    this.raised = true;
    box.showPopover();
    const doc = box.ownerDocument;
    const Observer = doc.defaultView!.MutationObserver;
    // A modal window opened now would be above: the box goes on top again
    this.windows = new Observer((records) => {
      const opened = records.some(
        ({ target }) =>
          (target as Element).tagName === 'DIALOG' && (target as Element).matches('[open]'),
      );
      // With the focus inside no window is above (the box would be inert), and hiding would lose it
      if (!opened || box.contains(doc.activeElement)) return;
      box.hidePopover();
      box.showPopover();
    });
    this.windows.observe(doc.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
  }

  private lower(box: HTMLElement): void {
    if (!this.raised) return;
    this.raised = false;
    this.windows?.disconnect();
    this.windows = null;
    try {
      box.hidePopover();
    } catch {
      // Already out of the page: the browser has hidden it, older ones throw
    }
    // A closed popover sends no `mouseleave` or `focusout`: nothing is held any more
    this.holding.mouse = this.holding.focus = false;
    this.toasts.resume();
  }

  /** A click on the X of a hidden toast must not move the focus into it. */
  protected keepFocusOut(event: Event, m: FmcToastItem): void {
    if (m.announce === false) event.preventDefault();
  }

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
    return FMC_SEVERITY_ICONS[m.severity];
  }

  protected token(m: FmcToastItem, part: 'bg' | 'text' | 'border'): string {
    return `var(--brand-${TOKENS[m.severity]}-${part})`;
  }
}
