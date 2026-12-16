import { DOCUMENT } from '@angular/common';
import {
  Directive,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  type Signal,
} from '@angular/core';
import { FmcFieldBase } from './field-base';
import { fmcOptionId, type FmcComboRow } from './combobox-popup';
import { FMC_SEARCH_FIELD_TEXTS } from './search-field-texts';

/**
 * Testo senza accenti, maiuscole e spazi doppi o ai lati: «Perù» e «  peru » sono lo stesso testo.
 * Serve al filtro dell'autocompletamento e al confronto di ciò che si è scritto con le opzioni.
 */
export function fmcFold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Base dei campi con elenco a tendina (combobox ARIA, modello «editable combobox with list
 * autocomplete»): il fuoco resta sempre sul campo e la riga attiva si indica con
 * `aria-activedescendant`.
 *
 * Tastiera: le frecce aprono l'elenco e scorrono le righe (a giro, saltando quelle disabilitate);
 * Invio sceglie la riga attiva e **non invia il form** (senza riga attiva lascia fare al form);
 * Esc chiude l'elenco e, solo se si vedeva (righe o messaggio), ferma l'evento: dentro un
 * `<dialog>` la finestra non si chiude, e un secondo Esc è della finestra. Con l'elenco aperto ma
 * senza niente da mostrare Esc è subito della finestra. Uscendo dal campo l'elenco si chiude.
 *
 * Chi estende dà le righe, cosa succede a sceglierne una (`choose`) e cosa fare del testo lasciato
 * a metà (`settle`); la grafica sta in `fmc-combobox-popup` e in form.css.
 */
@Directive()
export abstract class FmcComboboxBase<T> extends FmcFieldBase<T> {
  protected readonly searchTexts = inject(FMC_SEARCH_FIELD_TEXTS);
  private readonly document = inject(DOCUMENT);

  protected readonly open = signal(false);
  /** Indice della riga attiva in `rows`; -1 = nessuna. */
  protected readonly active = signal(-1);

  /** Le righe che si vedono adesso (già filtrate e tagliate). */
  protected abstract readonly rows: Signal<readonly FmcComboRow[]>;
  /** Testo al posto dell'elenco quando non ci sono righe; `null` = niente da mostrare. */
  protected abstract readonly popupMessage: Signal<string | null>;
  /** Annuncio ai lettori di schermo: vuoto a elenco chiuso. */
  protected abstract readonly status: Signal<string>;

  /** Sceglie la riga `index` di `rows`. */
  protected abstract choose(index: number): void;
  /** Il campo perde il fuoco o si preme Invio senza riga attiva: decide del testo lasciato. */
  protected abstract settle(): void;

  /** Disabilitato o in sola lettura: niente elenco. */
  protected readonly inactive = computed(() => this.isDisabled() || this.readonly());
  protected readonly listId = computed(() => `${this.fieldId()}-list`);
  /** Elenco aperto con almeno una riga: lo stato di `aria-expanded`. */
  protected readonly expanded = computed(
    () => this.open() && !this.inactive() && this.rows().length > 0,
  );
  /** Il riquadro si vede anche solo con un messaggio (nessun risultato, caricamento). */
  protected readonly popupVisible = computed(
    () =>
      this.open() && !this.inactive() && (this.rows().length > 0 || this.popupMessage() !== null),
  );
  protected readonly activeId = computed(() => {
    const index = this.active();
    return this.expanded() && index >= 0 && index < this.rows().length
      ? fmcOptionId(this.fieldId(), index)
      : null;
  });

  constructor() {
    super();
    const injector = inject(Injector);
    // La riga attiva resta in vista nell'elenco che scorre. Solo nel browser, dopo il disegno
    effect(() => {
      const id = this.activeId();
      if (!id) return;
      afterNextRender(
        () => this.document.getElementById(id)?.scrollIntoView?.({ block: 'nearest' }),
        { injector },
      );
    });
  }

  /** Indice della prima riga non disabilitata, -1 se non ce n'è. */
  protected firstEnabled(): number {
    return this.rows().findIndex((row) => !row.disabled);
  }

  /** Riga attiva all'apertura con le frecce o con il clic. */
  protected startIndex(): number {
    return this.firstEnabled();
  }

  protected openList(): void {
    if (this.inactive()) return;
    this.open.set(true);
    this.active.set(this.startIndex());
  }

  /** Clic sul campo: apre l'elenco (non lo chiude, per non fargli «ballare» il clic che dà il fuoco). */
  protected clickInput(): void {
    if (!this.open()) this.openList();
  }

  protected closeList(): void {
    this.open.set(false);
  }

  private move(step: 1 | -1): void {
    const rows = this.rows();
    const count = rows.length;
    let index = this.active();
    for (let tried = 0; tried < count; tried++) {
      index = index < 0 ? (step > 0 ? 0 : count - 1) : (index + step + count) % count;
      if (!rows[index]?.disabled) {
        this.active.set(index);
        return;
      }
    }
  }

  protected keydown(event: KeyboardEvent): void {
    if (this.inactive() || event.isComposing) return;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault();
        if (this.expanded()) this.move(event.key === 'ArrowDown' ? 1 : -1);
        else this.openList();
        return;
      case 'Enter':
        if (this.expanded() && this.active() >= 0) {
          // Senza preventDefault l'Invio invierebbe il form invece di scegliere la riga
          event.preventDefault();
          this.choose(this.active());
        } else {
          this.settle();
        }
        return;
      case 'Escape': {
        // Si ferma solo se c'è un riquadro da chiudere: «aperto» senza righe né messaggio (testo
        // corto, servizio non disponibile) non si vede, e lì Esc è della finestra che contiene il campo
        const visible = this.popupVisible();
        this.closeList();
        if (!visible) return;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
    }
  }

  protected blur(): void {
    this.closeList();
    this.settle();
    this.leave();
  }
}
