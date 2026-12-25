import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FmcFloatingPanel } from '@fmc/ui/tooltip';
import { fmcFold } from './combobox-base';
import { fmcOptionId } from './combobox-popup';
import { FmcFieldBase, provideFieldAccessor } from './field-base';
import { FmcFieldFrame } from './field-frame';

export interface FmcOption<V = string | number> {
  value: V;
  label: string;
  disabled?: boolean;
}

/** Una riga della select: un'opzione (con la sua posizione in `options`) o la voce vuota. */
interface Entry<V> {
  key: string;
  label: string;
  option: FmcOption<V> | null;
}

/** PageUp and PageDown move by this many rows. */
const PAGE = 10;
/** Letters typed closer than this belong to the same search. */
const TYPEAHEAD_MS = 500;

/**
 * Select del pacchetto (U39): la tendina del browser non manda a capo le voci. È il modello
 * «select-only combobox» di ARIA APG: un pulsante `role="combobox"` che tiene sempre il fuoco e un
 * `role="listbox"` in un pannello flottante. Il valore emesso è quello dell'opzione con il suo tipo
 * (numero resta numero); la voce vuota emette null.
 *
 * Voce vuota (`allowEmpty`, di default sì):
 * - senza `defaultValue`: «Select…» in cima, come invito a scegliere;
 * - con `defaultValue`: il default va in cima e la voce in cima sparisce (si parte già da una
 *   scelta); se il campo non è obbligatorio resta «—» in fondo, per svuotarlo. Se il form non
 *   ha ancora un valore, «Select…» torna in cima: si vede quello che il form invierà.
 *
 * Keyboard (list closed): down, up, Enter and Space open it, Home and End open it on the first and
 * last option, a letter opens it on the option that starts so. List open: arrows, Home, End,
 * PageUp and PageDown (ten rows) move without going round; Enter, Space and Alt+up choose; Tab
 * chooses and goes on; Esc closes without choosing and stops there, so a window around the field
 * stays open. Disabled options are skipped. Read-only shows as disabled.
 */
@Component({
  selector: 'fmc-select-field',
  imports: [FmcFieldFrame, FmcFloatingPanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideFieldAccessor(() => FmcSelectField)],
  host: { '(click)': 'focusFromLabel($event)' },
  template: `
    <fmc-field-frame
      [fieldId]="fieldId()"
      [label]="label()"
      [labelHidden]="labelHidden()"
      [required]="required()"
      [help]="helpBelow()"
      [error]="fieldError()"
      [announce]="errorAnnounced()"
      [helpId]="helpId()"
      [errorId]="errorId()"
      [tooltip]="tipText()"
      [tipId]="tipId()"
      [tipLabel]="tipLabel()"
    >
      <div class="fmc-select">
        <!-- The name of the combobox is the label (for), its value is the content -->
        <button
          #control
          type="button"
          class="fmc-input fmc-select-button"
          role="combobox"
          aria-haspopup="listbox"
          [id]="fieldId()"
          [disabled]="inactive()"
          [attr.aria-expanded]="expanded()"
          [attr.aria-controls]="expanded() ? listId() : null"
          [attr.aria-activedescendant]="activeId()"
          [attr.aria-required]="required() || null"
          [attr.aria-invalid]="fieldError() ? true : null"
          [attr.aria-describedby]="describedBy()"
          [attr.aria-readonly]="readonly() || null"
          (click)="toggle(control)"
          (keydown)="keydown($event)"
          (keyup.space)="$event.preventDefault()"
          (blur)="leaveField()"
        >
          <span class="fmc-select-value" [class.fmc-select-placeholder]="!selected()?.option">{{
            selected()?.label
          }}</span>
          <i class="bi bi-chevron-down fmc-select-arrow" aria-hidden="true"></i>
        </button>
        @if (name(); as fieldName) {
          <input type="hidden" [name]="fieldName" [value]="formValue()" [disabled]="inactive()" />
        }
        @if (expanded()) {
          <!-- A press in the panel must not take the focus from the field. It scrolls, and Chrome
               would make it a stop of Tab: the Tab that chooses would end in a panel about to go -->
          <div
            fmcFloatingPanel
            tabindex="-1"
            class="fmc-floating fmc-select-panel"
            [anchor]="control"
            (mousedown)="$event.preventDefault()"
          >
            <ul class="fmc-select-list" role="listbox" [id]="listId()" [attr.aria-label]="label()">
              @for (entry of entries(); track entry.key) {
                <li
                  class="fmc-select-option"
                  role="option"
                  [id]="optionId($index)"
                  [class.fmc-select-active]="$index === active()"
                  [class.fmc-select-placeholder]="!entry.option"
                  [attr.aria-selected]="$index === selectedIndex()"
                  [attr.aria-disabled]="entry.option?.disabled ? true : null"
                  (click)="choose($index)"
                >
                  <span class="fmc-select-label">{{ entry.label }}</span>
                  <i class="bi bi-check-lg fmc-select-check" aria-hidden="true"></i>
                </li>
              }
            </ul>
          </div>
        }
      </div>
    </fmc-field-frame>
  `,
})
export class FmcSelectField<V = string | number> extends FmcFieldBase<V> {
  readonly options = input<readonly FmcOption<V>[]>([]);
  /** Valore di default (dai metadati): la sua opzione va in cima. Il valore iniziale lo dà il form. */
  readonly defaultValue = input<V | null | undefined>(undefined);
  /** Testo della voce vuota in cima, al posto di `selectPlaceholder` di FMC_FORM_TEXTS. */
  readonly emptyLabel = input<string | null | undefined>(null);
  /** Senza voce vuota quando un valore c'è sempre (es. l'anno da mostrare). */
  readonly allowEmpty = input(true, { transform: booleanAttribute });

  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly opened = signal(false);
  private readonly activeIndex = signal(-1);
  private search = { text: '', at: 0 };

  private readonly defaultOption = computed(() => {
    const value = this.defaultValue();
    return value == null ? undefined : this.options().find((o) => o.value === value);
  });

  /** Le righe nell'ordine in cui si vedono; la chiave è la posizione in `options` ('' = vuota). */
  protected readonly entries = computed<Entry<V>[]>(() => {
    const options = this.options();
    const first = this.defaultOption();
    const ordered = first ? [first, ...options.filter((o) => o !== first)] : options;
    const rows: Entry<V>[] = ordered.map((option) => ({
      key: String(options.indexOf(option)),
      label: option.label,
      option,
    }));
    if (!this.allowEmpty()) return rows;
    // Senza default, o con il default ma nessun valore nel form: «Select…» in cima, altrimenti il
    // campo mostrerebbe il default come scelto mentre il form vale null
    if (!first || this.value() == null) {
      const label = this.emptyLabel() ?? this.texts.selectPlaceholder;
      return [{ key: '', label, option: null }, ...rows];
    }
    // Facoltativo: «—» in fondo per tornare a nessun valore
    const clear: Entry<V> = { key: '', label: this.texts.clearOption, option: null };
    return this.required() ? rows : [...rows, clear];
  });

  /** Row of the value; -1 when the value is not among the options: the field shows nothing. */
  protected readonly selectedIndex = computed(() => {
    const value = this.value();
    return this.entries().findIndex((entry) =>
      entry.option ? entry.option.value === value : value == null,
    );
  });
  protected readonly selected = computed(() => this.entries()[this.selectedIndex()]);
  protected readonly formValue = computed(() => {
    const value = this.value();
    return value == null ? '' : String(value);
  });

  protected readonly inactive = computed(() => this.isDisabled() || this.readonly());
  protected readonly listId = computed(() => `${this.fieldId()}-list`);
  protected readonly expanded = computed(
    () => this.opened() && !this.inactive() && this.entries().length > 0,
  );
  /** Row under the keyboard, not yet chosen; -1 = none. */
  protected readonly active = computed(() => {
    const index = this.activeIndex();
    return this.expanded() && index < this.entries().length ? index : -1;
  });
  protected readonly activeId = computed(() =>
    this.active() >= 0 ? this.optionId(this.active()) : null,
  );

  constructor() {
    super();
    const injector = inject(Injector);
    // Disabled or read-only: the list closes, and does not come back by itself
    effect(() => {
      if (this.inactive()) untracked(() => this.close());
    });
    // The active row stays visible in the list, once the panel has its height
    effect(() => {
      const id = this.activeId();
      if (id) afterNextRender({ read: () => this.reveal(id) }, { injector });
    });
    // While open, in the browser only: a press outside or the field scrolled away closes the list
    effect((onCleanup) => {
      if (!this.expanded()) return;
      const button = untracked(() => this.controlElement())!;
      const outside = (event: Event) => {
        if (button.parentElement?.contains(event.target as Node)) return;
        this.close();
        this.onTouched();
      };
      this.document.addEventListener('pointerdown', outside, true);
      let seen = false;
      const observer =
        typeof IntersectionObserver === 'undefined'
          ? null
          : new IntersectionObserver((records) => {
              if (records[records.length - 1]?.isIntersecting) seen = true;
              else if (seen) this.close();
            });
      observer?.observe(button);
      onCleanup(() => {
        this.document.removeEventListener('pointerdown', outside, true);
        observer?.disconnect();
      });
    });
  }

  protected override requiredText(): string {
    return this.texts.requiredSelect;
  }

  /** The view follows the value signal: there is nothing to write in the button. */
  protected override writeControl(): void {
    return;
  }

  protected optionId(index: number): string {
    return fmcOptionId(this.fieldId(), index);
  }

  // A click on the label would click the button and open the list: like a native select, only focus
  protected focusFromLabel(event: Event): void {
    if (!(event.target as Element).closest('label.fmc-field-label')) return;
    event.preventDefault();
    this.controlElement()?.focus();
  }

  protected toggle(button: HTMLElement): void {
    // Safari does not focus a button on click
    button.focus();
    if (this.expanded()) this.close();
    else this.open();
  }

  protected leaveField(): void {
    this.close();
    this.onTouched();
  }

  protected choose(index: number): void {
    const entry = this.entries()[index];
    if (!entry || entry.option?.disabled) return;
    const changed = index !== this.selectedIndex();
    this.close();
    if (changed) this.updateValue(entry.option ? entry.option.value : null);
  }

  private open(index = this.startIndex()): void {
    if (this.inactive()) return;
    this.opened.set(true);
    this.activeIndex.set(index);
  }

  private close(): void {
    this.opened.set(false);
    this.search = { text: '', at: 0 };
  }

  /** Chooses the active row and closes (Enter, Space, Alt+up, Tab). */
  private take(): void {
    const index = this.active();
    if (index >= 0) this.choose(index);
    else this.close();
  }

  /**
   * The chosen row. None when the value is not among the options or its option is disabled: opening
   * and leaving the list must not change it.
   */
  private startIndex(): number {
    const index = this.selectedIndex();
    return this.entries()[index]?.option?.disabled ? -1 : index;
  }

  /** First row that can be chosen from `index` on, in the direction of `step`; -1 = none. */
  private enabledFrom(index: number, step: 1 | -1): number {
    const entries = this.entries();
    for (let i = index; i >= 0 && i < entries.length; i += step) {
      if (!entries[i].option?.disabled) return i;
    }
    return -1;
  }

  private move(step: 1 | -1, by = 1): void {
    const last = this.entries().length - 1;
    // With no active row, down starts from the top and up from the bottom
    const from = this.active() >= 0 ? this.active() : step === 1 ? -1 : last + 1;
    const target = Math.min(Math.max(from + step * by, 0), last);
    let next = this.enabledFrom(target, step);
    if (next < 0) next = this.enabledFrom(target, step === 1 ? -1 : 1);
    if (next >= 0) this.activeIndex.set(next);
  }

  protected keydown(event: KeyboardEvent): void {
    if (this.inactive() || event.isComposing || event.ctrlKey || event.metaKey) return;
    const open = this.expanded();
    const key = event.key;
    switch (key) {
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault();
        if (event.altKey) {
          if (key === 'ArrowDown') {
            if (!open) this.open();
          } else if (open) this.take();
        } else if (open) this.move(key === 'ArrowDown' ? 1 : -1);
        else this.open();
        return;
      case 'Home':
      case 'End': {
        event.preventDefault();
        const last = this.entries().length - 1;
        const index = key === 'Home' ? this.enabledFrom(0, 1) : this.enabledFrom(last, -1);
        if (open) this.activeIndex.set(index);
        else this.open(index);
        return;
      }
      case 'PageUp':
      case 'PageDown':
        if (!open) return;
        event.preventDefault();
        this.move(key === 'PageDown' ? 1 : -1, PAGE);
        return;
      case 'Enter':
        // Prevented: it must neither click the button nor send the form
        event.preventDefault();
        if (open) this.take();
        else this.open();
        return;
      case ' ':
        event.preventDefault();
        // Part of a running search when an option goes on that way, else the key that chooses
        if (this.continues(key)) this.type(key);
        else if (open) this.take();
        else this.open();
        return;
      case 'Escape':
        if (!open) return;
        // Stopped here: the first Esc is of the list, the next one of the window around it
        event.preventDefault();
        event.stopPropagation();
        this.close();
        return;
      case 'Tab':
        if (open) this.take();
        return;
      default:
        if (key.length !== 1 || event.altKey) return;
        event.preventDefault();
        this.type(key);
    }
  }

  private searchSoFar(): string {
    return Date.now() - this.search.at < TYPEAHEAD_MS ? this.search.text : '';
  }

  private continues(char: string): boolean {
    const before = this.searchSoFar();
    return !!before && this.match(before + char, 0) >= 0;
  }

  /** First row from `from`, going round, whose label starts with `text` (no accents, no case). */
  private match(text: string, from: number): number {
    const query = fmcFold(text) + (/\s$/.test(text) ? ' ' : '');
    const entries = this.entries();
    for (let n = 0; n < entries.length; n++) {
      const index = (from + n) % entries.length;
      const entry = entries[index];
      if (!entry.option?.disabled && fmcFold(entry.label).startsWith(query)) return index;
    }
    return -1;
  }

  private type(char: string): void {
    const text = this.searchSoFar() + char;
    const current = this.expanded() ? this.active() : this.startIndex();
    if (!this.expanded()) this.open();
    this.search = { text, at: Date.now() };
    // One letter, also repeated, goes to the next option; more letters stay on a good one
    const repeated = [...text].every((c) => c === text[0]);
    const found = repeated
      ? this.match(text[0], current + 1)
      : this.match(text, Math.max(current, 0));
    if (found >= 0) this.activeIndex.set(found);
  }

  // Scrolls the list only, never the page
  private reveal(id: string): void {
    const option = this.host.querySelector<HTMLElement>(`[id="${id}"]`);
    const panel = option?.closest<HTMLElement>('.fmc-select-panel');
    if (!option || !panel) return;
    const top = option.offsetTop;
    const bottom = top + option.offsetHeight;
    if (top < panel.scrollTop) panel.scrollTop = top;
    else if (bottom > panel.scrollTop + panel.clientHeight) {
      panel.scrollTop = bottom - panel.clientHeight;
    }
  }
}
