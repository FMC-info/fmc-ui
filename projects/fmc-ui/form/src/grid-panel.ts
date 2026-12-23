// Internal: what the panels with a grid share (the days of a month, the months of a year).
import {
  afterNextRender,
  Directive,
  ElementRef,
  inject,
  Injector,
  LOCALE_ID,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { FMC_FORM_TEXTS } from '@fmc/ui/texts';
import { fmcTrapTab } from './picker-popup';

/**
 * A modal dialog with a grid whose cells carry their value in an attribute. Arrows and the other
 * keys of the grid move one cell in the Tab order, Enter and Space choose it, the keyboard never
 * leaves the limits. The first cell takes the focus when the panel opens.
 */
@Directive()
export abstract class FmcGridPanel {
  protected readonly texts = inject(FMC_FORM_TEXTS);
  protected readonly locale = inject(LOCALE_ID);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  /** The cell under the keyboard. */
  protected abstract readonly current: WritableSignal<string>;
  protected abstract readonly todayOff: Signal<boolean>;
  /** Attribute of a cell that holds its value. */
  protected abstract readonly cellAttribute: string;
  /** The cell a key leads to from `current`, or null when the key is not of the grid. */
  protected abstract target(current: string, event: KeyboardEvent): string | null;
  protected abstract clamp(value: string): string;
  protected abstract pick(value: string): void;

  constructor() {
    this.focusCurrent();
  }

  protected trap(event: KeyboardEvent): void {
    fmcTrapTab(event, this.host);
  }

  protected move(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Enter') {
      // Prevented: it must not send the form around the field
      event.preventDefault();
      if (!event.repeat) this.pick(this.current());
      return;
    }
    if (event.key === ' ') {
      // Chosen on release, as a button: the focus goes back to a button only after the key
      event.preventDefault();
      return;
    }
    const next = this.target(this.current(), event);
    if (next === null) return;
    event.preventDefault();
    this.current.set(this.clamp(next));
    this.focusCurrent();
  }

  protected release(event: KeyboardEvent): void {
    if (event.key !== ' ') return;
    event.preventDefault();
    this.pick(this.current());
  }

  private focusCurrent(): void {
    // After the panel is placed (a write hook) and the cells are drawn
    afterNextRender(
      {
        read: () =>
          this.host
            .querySelector<HTMLElement>(`[${this.cellAttribute}="${this.current()}"]`)
            ?.focus(),
      },
      { injector: this.injector },
    );
  }
}
