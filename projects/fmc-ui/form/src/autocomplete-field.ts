import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  effect,
  input,
  linkedSignal,
  numberAttribute,
  output,
  signal,
  untracked,
} from '@angular/core';
import type { ValidationErrors, Validator } from '@angular/forms';
import { FmcComboboxBase, fmcFold } from './combobox-base';
import { FmcComboboxPopup, type FmcComboRow } from './combobox-popup';
import { provideFieldAccessor, provideFieldValidator } from './field-base';
import { FmcFieldFrame } from './field-frame';
import type { FmcOption } from './select-field';

/** Chiave dell'errore sul controllo: il testo lasciato nel campo non è una delle opzioni. */
export const FMC_AUTOCOMPLETE_NO_MATCH = 'autocompleteNoMatch';

/**
 * Chiave esterna (FK) con ricerca scrivibile al posto della tendina. Le opzioni in pagina si
 * filtrano qui, senza accenti né maiuscole (quelle che iniziano col testo vengono prima); una
 * pagina che le chiede al server ascolta `typedChange` e tiene `loading` acceso nell'attesa.
 * Il valore del controllo è quello dell'opzione scelta, con il suo tipo (un id numerico resta
 * numero), mai il testo scritto.
 *
 * - Scrivere non cambia il valore: cambia solo scegliendo una riga (clic, Invio) o uscendo dal
 *   campo con un testo che è esattamente quello di un'opzione.
 * - Uscire con un testo che non corrisponde a nessuna opzione dà l'errore `autocompleteNoMatch`
 *   (il campo è anche un validatore) e non tocca il valore. L'errore sparisce riscrivendo.
 * - Svuotare il testo mette il valore a `null`: con `required` lo dice l'errore dell'obbligatorio.
 * - Al massimo `maxRows` righe; se i risultati sono di più, sotto l'elenco un testo invita a
 *   restringere la ricerca.
 *
 * Combobox ARIA: vedi FmcComboboxBase.
 */
@Component({
  selector: 'fmc-autocomplete-field',
  imports: [FmcFieldFrame, FmcComboboxPopup],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    provideFieldAccessor(() => FmcAutocompleteField),
    provideFieldValidator(() => FmcAutocompleteField),
  ],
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
      <div class="fmc-combobox">
        <input
          #control
          class="fmc-input"
          type="text"
          role="combobox"
          autocomplete="off"
          aria-autocomplete="list"
          [id]="fieldId()"
          [attr.name]="name()"
          [value]="text()"
          [disabled]="isDisabled()"
          [readOnly]="readonly()"
          [required]="required()"
          [attr.placeholder]="placeholder()"
          [attr.aria-required]="required() || null"
          [attr.aria-invalid]="fieldError() ? true : null"
          [attr.aria-describedby]="describedBy()"
          [attr.aria-readonly]="readonly() || null"
          [attr.aria-expanded]="expanded()"
          [attr.aria-controls]="expanded() ? listId() : null"
          [attr.aria-activedescendant]="activeId()"
          (input)="typing($any($event.target).value)"
          (keydown)="keydown($event)"
          (click)="clickInput()"
          (blur)="blur()"
        />
        <fmc-combobox-popup
          [anchor]="control"
          [fieldId]="fieldId()"
          [listId]="listId()"
          [label]="label()"
          [visible]="popupVisible()"
          [rows]="rows()"
          [active]="active()"
          [message]="popupMessage()"
          [footer]="footer()"
          [status]="status()"
          (chosen)="choose($event)"
        />
      </div>
    </fmc-field-frame>
  `,
})
export class FmcAutocompleteField<V = string | number>
  extends FmcComboboxBase<V>
  implements Validator
{
  readonly options = input<readonly FmcOption<V>[]>([]);
  /** Righe mostrate al massimo (default 10). */
  readonly maxRows = input(10, { transform: (value: unknown) => numberAttribute(value, 10) });
  /** The options are being fetched: the list says `loading` of FMC_SEARCH_FIELD_TEXTS. */
  readonly loading = input(false, { transform: booleanAttribute });
  /** The text as the user writes it (also emptied), for a page that asks the server. */
  readonly typedChange = output<string>();
  /** The server has already searched: the options are shown as received, not filtered here. */
  readonly serverFiltered = input(false, { transform: booleanAttribute });

  /** Testo scritto dall'utente e non ancora scelto; `null` = il campo mostra l'opzione del valore. */
  private readonly typed = signal<string | null>(null);
  /** Uscito con un testo che non è un'opzione: l'errore resta finché non si riscrive o si sceglie. */
  private readonly unmatched = signal(false);

  private readonly folded = computed(() => this.options().map((o) => fmcFold(o.label)));

  /** Le opzioni che corrispondono a ciò che è scritto: prima quelle che iniziano col testo. */
  private readonly matches = computed<FmcOption<V>[]>(() => {
    const query = fmcFold(this.typed() ?? '');
    const options = this.options();
    if (!query || this.serverFiltered()) return [...options];
    const folded = this.folded();
    const starts: FmcOption<V>[] = [];
    const inside: FmcOption<V>[] = [];
    options.forEach((option, i) => {
      const text = folded[i] ?? '';
      if (text.startsWith(query)) starts.push(option);
      else if (text.includes(query)) inside.push(option);
    });
    return [...starts, ...inside];
  });

  private readonly shownOptions = computed(() => this.matches().slice(0, this.maxRows()));

  protected readonly rows = computed<readonly FmcComboRow[]>(() =>
    this.shownOptions().map((o) => ({ label: o.label, disabled: o.disabled })),
  );

  // Rows that are other options, not only a new array of the same ones
  private readonly shownValues = computed(() => this.shownOptions(), {
    equal: (a, b) =>
      a.length === b.length &&
      a.every((o, i) => o.value === b[i].value && !o.disabled === !b[i].disabled),
  });

  // With `serverFiltered`, the options there were when the text changed: they answer an older one
  private readonly answered = signal<readonly FmcOption<V>[] | null>(null);
  private readonly outdated = computed(() => this.answered() === this.options());

  // Options that arrive later (a server search) put the active row back on the first one;
  // until they do, no row of an older text is active
  protected override readonly active = linkedSignal({
    source: () => [this.shownValues(), this.outdated()],
    computation: () => untracked(() => (this.open() && !this.outdated() ? this.startIndex() : -1)),
  });

  protected readonly popupMessage = computed(() => {
    if (this.rows().length) return null;
    return this.loading() ? this.searchTexts.loading : this.searchTexts.noResults;
  });

  protected readonly footer = computed(() => {
    // With rows on screen the wait is told under them
    if (this.loading()) return this.rows().length ? this.searchTexts.loading : null;
    return this.matches().length > this.shownOptions().length
      ? this.searchTexts.moreResults.replace('{count}', String(this.shownOptions().length))
      : null;
  });

  protected readonly status = computed(() => {
    if (!this.popupVisible()) return '';
    if (this.loading()) return this.searchTexts.loading;
    return this.rows().length
      ? this.searchTexts.resultsAvailable.replace('{count}', String(this.matches().length))
      : this.searchTexts.noResults;
  });

  /** Ciò che si vede nel campo: il testo scritto, altrimenti l'opzione del valore. */
  protected readonly text = computed(() => this.typed() ?? this.labelOf(this.value()));

  // The label last seen for a value: a later answer of the server may not have its option
  private known: FmcOption<V> | null = null;

  private labelOf(value: V | null): string {
    const option = this.options().find((o) => o.value === value);
    if (option) this.known = option;
    return option?.label ?? (this.known?.value === value ? this.known.label : '');
  }

  private exactOption(query: string): FmcOption<V> | undefined {
    return this.options().find((o) => !o.disabled && fmcFold(o.label) === query);
  }

  constructor() {
    super();
    // An answer that comes after the field was left may hold the very text written
    effect(() => {
      this.options();
      untracked(() => {
        if (!this.unmatched() || this.inactive()) return;
        const exact = this.exactOption(fmcFold(this.typed() ?? ''));
        if (exact) this.select(exact);
      });
    });
  }

  validate(): ValidationErrors | null {
    return this.unmatched() ? { [FMC_AUTOCOMPLETE_NO_MATCH]: true } : null;
  }

  protected override ownErrors(): Record<string, string> {
    return { [FMC_AUTOCOMPLETE_NO_MATCH]: this.searchTexts.noMatch };
  }

  protected override requiredText(): string {
    return this.texts.requiredSelect;
  }

  override writeValue(value: V | null): void {
    // Un valore scritto dal form (reset, setValue) vince su ciò che si stava scrivendo
    this.typed.set(null);
    this.unmatched.set(false);
    super.writeValue(value);
  }

  protected override writeControl(element: HTMLElement, value: V | null): void {
    (element as HTMLInputElement).value = this.labelOf(value);
  }

  protected override startIndex(): number {
    // Aprendo senza aver scritto, la riga attiva è l'opzione già scelta
    const value = this.value();
    if (this.typed() === null && value !== null) {
      const index = this.shownOptions().findIndex((o) => o.value === value && !o.disabled);
      if (index >= 0) return index;
    }
    return super.startIndex();
  }

  protected override keydown(event: KeyboardEvent): void {
    // Enter while the options are on their way: neither an error of the text nor a send of the
    // form; with `serverFiltered` the rows still there are those of an older text
    const waiting =
      this.loading() && (!this.rows().length || this.serverFiltered()) && !this.inactive();
    if (event.key === 'Enter' && waiting && !event.isComposing) {
      event.preventDefault();
      return;
    }
    super.keydown(event);
  }

  protected typing(text: string): void {
    this.typed.set(text);
    if (this.unmatched()) {
      this.unmatched.set(false);
      this.revalidate();
    }
    this.open.set(true);
    const server = this.serverFiltered();
    if (server) this.answered.set(this.options());
    this.active.set(server ? -1 : this.firstEnabled());
    // Testo svuotato: nessuna scelta. Il valore non cambia finché c'è un testo da correggere
    if (!fmcFold(text) && this.value() !== null) this.updateValue(null);
    this.typedChange.emit(text);
  }

  protected choose(index: number): void {
    const option = this.shownOptions()[index];
    if (!option || option.disabled) return;
    this.select(option);
    this.closeList();
  }

  private select(option: FmcOption<V>): void {
    const wasUnmatched = this.unmatched();
    this.known = option;
    this.unmatched.set(false);
    this.typed.set(null);
    // Il campo mostra l'etichetta anche se il valore non cambia (testo scritto con altre maiuscole)
    const element = this.controlElement() as HTMLInputElement | undefined;
    if (element) element.value = option.label;
    if (this.value() !== option.value) this.updateValue(option.value);
    // Cambiando il valore il form ha già rifatto i controlli
    else if (wasUnmatched) this.revalidate();
  }

  /**
   * Il campo perde il fuoco, o Invio senza riga attiva: un testo uguale a un'opzione la sceglie,
   * un testo vuoto resta vuoto, ogni altro testo è un errore e il valore non cambia.
   */
  protected settle(): void {
    const text = this.typed();
    if (text === null) return;
    const query = fmcFold(text);
    if (!query) {
      this.typed.set(null);
      return;
    }
    const exact = this.exactOption(query);
    if (exact) {
      this.select(exact);
      return;
    }
    if (!this.unmatched()) {
      this.unmatched.set(true);
      this.revalidate();
    }
  }
}
