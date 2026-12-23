// Internal: the panel of a field that picks its value from it (the calendar of the date field).
import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, signal, untracked, type Signal } from '@angular/core';

const TAB_STOPS =
  'button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), ' +
  'select:not([disabled]), [tabindex="0"]';

/** Tab and Shift+Tab go round inside a modal panel. */
export function fmcTrapTab(event: KeyboardEvent, panel: HTMLElement): void {
  if (event.key !== 'Tab') return;
  const stops = Array.from(panel.querySelectorAll<HTMLElement>(TAB_STOPS));
  const last = stops.length - 1;
  const index = stops.indexOf(panel.ownerDocument.activeElement as HTMLElement);
  const next = event.shiftKey ? (index <= 0 ? last : -1) : index < 0 || index === last ? 0 : -1;
  // In the middle the browser moves the focus by itself
  if (next < 0) return;
  event.preventDefault();
  stops[next]?.focus();
}

export interface FmcPickerPopupConfig {
  /** Disabled or read-only: the panel closes and does not open. */
  inactive: Signal<boolean>;
  /** The person left the whole field, panel included. */
  left: () => void;
}

/**
 * Open and close of such a panel. The controls of the field and the panel share a `root` element:
 * a press or a focus outside it leaves the field, a focus that moves inside it does not.
 * Call it in an injection context.
 */
export function fmcPickerPopup(config: FmcPickerPopupConfig) {
  const document = inject(DOCUMENT);
  const place = signal<{ root: HTMLElement; opener: HTMLElement } | null>(null);
  const expanded = computed(() => !!place() && !config.inactive());

  /** `restore` gives the focus back to what opened the panel. */
  const close = (restore = false): void => {
    const current = untracked(place);
    if (!current) return;
    // Before the panel leaves the page: a focused element removed sends the focus to the body
    if (restore) current.opener.focus({ preventScroll: true });
    place.set(null);
  };

  effect(() => {
    if (config.inactive()) untracked(() => close());
  });

  // While open, in the browser only: a press outside, or the field scrolled away
  effect((onCleanup) => {
    const current = place();
    if (!current) return;
    const { root } = current;
    const outside = (event: Event) => {
      const target = event.target as Element;
      // The bubble of a suggestion stands on the page, but belongs to a button (U41)
      if (root.contains(target) || target.closest?.('.fmc-tip')) return;
      close();
      config.left();
    };
    document.addEventListener('pointerdown', outside, true);
    let seen = false;
    const observer =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver((records) => {
            if (records[records.length - 1]?.isIntersecting) seen = true;
            else if (seen) close(root.contains(document.activeElement));
          });
    observer?.observe(root);
    onCleanup(() => {
      document.removeEventListener('pointerdown', outside, true);
      observer?.disconnect();
    });
  });

  return {
    expanded,
    close,
    open(root: HTMLElement, opener: HTMLElement): void {
      if (!untracked(config.inactive)) place.set({ root, opener });
    },
    /** Esc closes the panel and stops there, so a window around the field stays open. */
    keydown(event: KeyboardEvent): void {
      if (event.key !== 'Escape' || !expanded()) return;
      event.preventDefault();
      event.stopPropagation();
      close(true);
    },
    /** For `blur` and `focusout` of the controls and of the panel. */
    blur(event: Event, root: HTMLElement): void {
      const next = (event as FocusEvent).relatedTarget as Node | null | undefined;
      if (next && root.contains(next)) return;
      // While open, a focus that goes nowhere is a moment of the panel (Safari does not focus a
      // clicked button); a press outside is heard above
      if (!next && expanded()) return;
      close();
      config.left();
    },
  };
}
