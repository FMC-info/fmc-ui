import { DOCUMENT } from '@angular/common';
import {
  AfterContentChecked,
  booleanAttribute,
  DestroyRef,
  Directive,
  ElementRef,
  inject,
  input,
} from '@angular/core';
import { floatElement, type FloatingHandle } from './floating';

/** Wait before the bubble opens under the pointer. */
export const FMC_TIP_OPEN_MS = 400;
/** Wait before it closes when the pointer leaves: time to move onto the bubble. */
export const FMC_TIP_CLOSE_MS = 150;

// One bubble at a time in the page; it only ever changes in the browser, on an event
let openTip: FmcTip | null = null;

function focusIsVisible(target: Element): boolean {
  try {
    return target.matches(':focus-visible');
  } catch {
    return true;
  }
}

/**
 * Tooltip of a button (U41): a dark bubble above it, with the mouse after a short wait and with the
 * keyboard focus at once; never with a touch, so the name of the button must be enough by itself.
 * A click closes it, the pointer may move onto it (WCAG 1.4.13). Esc closes it and goes on: inside
 * a dialog the same press closes the dialog too (U05).
 *
 * Screen readers get the text from `aria-description` on the host, always, unless it repeats the
 * `aria-label`; the bubble is hidden from them. The bubble exists only while open.
 * Sheet: `@fmc/ui/styles/tooltip.css`.
 *
 * `fmcTipSilent`: the bubble only, with no description, where the text is told already: on the box
 * around a button that is off with `aria-disabled` (DaisyUI takes its pointer away), or on a text
 * that is cut to the eye and whole in the page.
 */
@Directive({
  selector: '[fmcTip]',
  host: {
    '(pointerenter)': 'pointerEnter($event)',
    '(pointerleave)': 'pointerLeave()',
    '(pointerdown)': 'pointerDown($event)',
    '(pointercancel)': 'pointerCancel()',
    '(focusin)': 'focusIn($event)',
    '(focusout)': 'focusOut($event)',
    '(click)': 'clicked()',
  },
})
export class FmcTip implements AfterContentChecked {
  readonly fmcTip = input<string | null | undefined>();
  /**
   * `below` for a button with something to read right above it (the question of a window): the
   * bubble goes to the other side by itself when there is no room.
   */
  readonly fmcTipPlacement = input<'above' | 'below'>('above');
  /** No `aria-description` on the host: who reads the page has the text already. */
  readonly fmcTipSilent = input(false, { transform: booleanAttribute });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly doc = inject(DOCUMENT);
  private bubble: HTMLElement | null = null;
  private floating: FloatingHandle | null = null;
  private openTimer: ReturnType<typeof setTimeout> | undefined;
  private closeTimer: ReturnType<typeof setTimeout> | undefined;
  private byFocus = false;
  private pointerType = '';
  private described = false;

  private readonly onKey = (event: KeyboardEvent) => {
    // Neither stopped nor prevented: a dialog around still gets this Esc
    if (event.key === 'Escape') this.close();
  };

  constructor() {
    inject(DestroyRef).onDestroy(() => this.close());
  }

  // After the template of the parent: an `[attr.aria-label]` of this check is already there
  ngAfterContentChecked(): void {
    const text = this.text();
    if (text && !this.fmcTipSilent() && text !== this.host.getAttribute('aria-label')) {
      this.host.setAttribute('aria-description', text);
      this.described = true;
    } else if (this.described) {
      this.host.removeAttribute('aria-description');
      this.described = false;
    }
    if (!this.bubble || this.bubble.textContent === text) return;
    if (!text) {
      this.close();
      return;
    }
    this.bubble.textContent = text;
    this.floating?.update();
  }

  protected pointerEnter(event: PointerEvent): void {
    if (event.pointerType === 'touch') return;
    clearTimeout(this.closeTimer);
    clearTimeout(this.openTimer);
    if (!this.bubble) this.openTimer = setTimeout(() => this.open(), FMC_TIP_OPEN_MS);
  }

  protected pointerLeave(): void {
    clearTimeout(this.openTimer);
    this.closeSoon();
  }

  protected pointerDown(event: PointerEvent): void {
    this.pointerType = event.pointerType;
    clearTimeout(this.openTimer);
  }

  protected pointerCancel(): void {
    this.pointerType = '';
  }

  protected focusIn(event: FocusEvent): void {
    // A tap gives the focus too
    if (this.pointerType === 'touch' || !focusIsVisible(event.target as Element)) return;
    this.open();
    this.byFocus = this.bubble !== null;
  }

  protected focusOut(event: FocusEvent): void {
    if (this.host.contains(event.relatedTarget as Node | null)) return;
    this.pointerType = '';
    this.close();
  }

  protected clicked(): void {
    this.pointerType = '';
    this.close();
  }

  private text(): string {
    const text = this.fmcTip();
    return text?.trim() ? text : '';
  }

  // Opened by the keyboard it stays until the focus leaves, whatever the pointer does
  private closeSoon(): void {
    clearTimeout(this.closeTimer);
    if (this.bubble && !this.byFocus) {
      this.closeTimer = setTimeout(() => this.close(), FMC_TIP_CLOSE_MS);
    }
  }

  private open(): void {
    clearTimeout(this.openTimer);
    clearTimeout(this.closeTimer);
    const text = this.text();
    if (this.bubble || !text || !this.host.isConnected) return;
    openTip?.close();
    openTip = this;

    const bubble = this.doc.createElement('div');
    bubble.className = 'fmc-floating-panel fmc-tip';
    bubble.setAttribute('role', 'tooltip');
    bubble.setAttribute('aria-hidden', 'true');
    bubble.textContent = text;
    bubble.addEventListener('pointerenter', () => clearTimeout(this.closeTimer));
    bubble.addEventListener('pointerleave', () => this.closeSoon());
    // A press on the bubble must not take the focus from the button, which would close it
    bubble.addEventListener('mousedown', (event) => event.preventDefault());
    // Inside the open dialog around the button, or it would be inert under a modal one
    (this.host.closest('dialog[open]') ?? this.doc.body).appendChild(bubble);
    this.bubble = bubble;
    this.floating = floatElement(
      bubble,
      {
        anchor: this.host,
        align: 'center',
        matchWidth: 'none',
        placement: this.fmcTipPlacement(),
        gap: 8,
      },
      { fallback: 'fixed', scrolls: false },
    );
    this.doc.addEventListener('keydown', this.onKey, true);
  }

  private close(): void {
    clearTimeout(this.openTimer);
    clearTimeout(this.closeTimer);
    this.byFocus = false;
    if (!this.bubble) return;
    this.doc.removeEventListener('keydown', this.onKey, true);
    this.floating?.destroy();
    this.floating = null;
    this.bubble.remove();
    this.bubble = null;
    if (openTip === this) openTip = null;
  }
}
