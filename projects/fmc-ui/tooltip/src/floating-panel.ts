import {
  afterRenderEffect,
  DestroyRef,
  Directive,
  ElementRef,
  inject,
  input,
  numberAttribute,
} from '@angular/core';
import { floatElement, type FloatingHandle } from './floating';
import type { FmcFloatingMatchWidth, FmcFloatingSide } from './floating-position';

/**
 * A panel next to an anchor, in the top layer (native Popover API): above modal dialogs and never
 * cut by `overflow`. Put it on the panel element and create that element with `@if` when open; it
 * stays where it is in the DOM, so inside a modal `<dialog>` it is not inert. Closing it (Esc,
 * click outside, focus) belongs to who uses it.
 *
 * Sheet: `@fmc/ui/styles/tooltip.css`; `fmc-floating` gives the box its look. The room left is in
 * `--fmc-floating-max-height` and `--fmc-floating-max-width`: a narrower limit of the panel is
 * written as `min(18rem, var(--fmc-floating-max-height))`.
 *
 * Without the Popover API the panel is `position: absolute` under the anchor, which then must share
 * a `position: relative` parent with it.
 */
@Directive({
  selector: '[fmcFloatingPanel]',
  host: { class: 'fmc-floating-panel' },
})
export class FmcFloatingPanel {
  readonly anchor = input.required<HTMLElement>();
  readonly align = input<'start' | 'end'>('start');
  /** `min`: at least as wide as the anchor; `exact`: as wide; `none`: as its content. */
  readonly matchWidth = input<FmcFloatingMatchWidth>('min');
  /** Preference: the panel goes to the other side when only there it has room. */
  readonly placement = input<FmcFloatingSide>('below');
  readonly gap = input(4, { transform: numberAttribute });

  private floating: FloatingHandle | null = null;

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    // Never runs while prerendering
    afterRenderEffect({
      write: () => {
        const options = {
          anchor: this.anchor(),
          align: this.align(),
          matchWidth: this.matchWidth(),
          placement: this.placement(),
          gap: this.gap(),
        };
        if (this.floating) this.floating.update(options);
        else {
          this.floating = floatElement(element, options, {
            fallback: 'absolute',
            scrolls: true,
          });
        }
      },
    });
    inject(DestroyRef).onDestroy(() => this.floating?.destroy());
  }
}
