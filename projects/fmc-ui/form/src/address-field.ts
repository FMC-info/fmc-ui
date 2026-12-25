import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  Subject,
  catchError,
  defaultIfEmpty,
  defer,
  map,
  of,
  switchMap,
  timer,
  type Observable,
} from 'rxjs';
import { FmcComboboxBase } from './combobox-base';
import { FmcComboboxPopup, type FmcComboRow } from './combobox-popup';
import { provideFieldAccessor } from './field-base';
import { FmcFieldFrame } from './field-frame';

/** Caratteri da cui si cercano gli indirizzi: gli stessi di `SUGGEST_MIN_LENGTH` di fmc-django. */
export const FMC_ADDRESS_MIN_LENGTH = 3;
/** Attesa, in millisecondi, dall'ultimo tasto alla richiesta: una sola richiesta per pausa di scrittura. */
export const FMC_ADDRESS_DEBOUNCE_MS = 250;

/**
 * Un indirizzo suggerito, come lo restituisce `suggest()` di fmc-django (D31, I07): le chiavi hanno
 * i nomi dei campi d'indirizzo dei modelli, così chi ospita il campo riempie quelli del form con lo
 * stesso nome. `label` è l'indirizzo intero in una riga («Via Roma 10, 20100 Città (Provincia)»);
 * `street_number` è vuoto per una via; `province_name` è il nome, non la sigla.
 */
export interface FmcAddressSuggestion {
  label: string;
  street: string;
  street_number: string;
  city: string;
  postal_code: string;
  province_name: string;
}

interface Result {
  items: readonly FmcAddressSuggestion[];
  unavailable: boolean;
  /** Vero solo se `suggest` ha risposto: senza una ricerca «nessun risultato» non ha senso. */
  searched: boolean;
}

const NONE: Result = { items: [], unavailable: false, searched: false };

/**
 * Campo «via» con i suggerimenti di indirizzo (I07). Il pacchetto non sa come si chiede il
 * servizio: `suggest` è una funzione del progetto che riceve il testo e restituisce un Observable
 * dei suggerimenti (di solito una `GET` sull'endpoint che chiama `suggest()` di fmc-django).
 *
 * - Il valore del controllo è **il testo scritto**, sempre, anche senza scegliere niente: i
 *   suggerimenti aiutano, non obbligano (una via nuova o assente dalla mappa si scrive a mano).
 * - Scegliendo un suggerimento (clic o Invio) il campo emette `picked` e **non cambia il proprio
 *   valore**: chi ospita il campo riempie gli altri campi dell'indirizzo, questo compreso.
 * - Si cerca da `FMC_ADDRESS_MIN_LENGTH` caratteri (spazi ai lati esclusi), dopo
 *   `FMC_ADDRESS_DEBOUNCE_MS` dall'ultimo tasto. Ogni tasto annulla l'attesa e la richiesta in
 *   corso (`switchMap`, A18): una risposta superata non arriva mai.
 * - Se `suggest` dà errore il campo non si blocca: sotto compare «Suggestions are not
 *   available…» (`unavailable` di FMC_SEARCH_FIELD_TEXTS) e si continua a scrivere.
 *
 * Combobox ARIA: vedi FmcComboboxBase.
 */
@Component({
  selector: 'fmc-address-field',
  imports: [FmcFieldFrame, FmcComboboxPopup],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideFieldAccessor(() => FmcAddressField)],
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
          [value]="shown() ?? ''"
          [disabled]="isDisabled()"
          [readOnly]="readonly()"
          [required]="required()"
          [attr.maxlength]="maxlength()"
          [attr.placeholder]="placeholder()"
          [attr.aria-required]="required() || null"
          [attr.aria-invalid]="fieldError() ? true : null"
          [attr.aria-describedby]="describedByAll()"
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
          icon
          [anchor]="control"
          [fieldId]="fieldId()"
          [listId]="listId()"
          [label]="label()"
          [visible]="popupVisible()"
          [rows]="rows()"
          [active]="active()"
          [message]="popupMessage()"
          [status]="status()"
          (chosen)="choose($event)"
        />
      </div>
      @if (unavailable()) {
        <p class="fmc-field-help" [id]="unavailableId()">{{ searchTexts.unavailable }}</p>
      }
    </fmc-field-frame>
  `,
})
export class FmcAddressField extends FmcComboboxBase<string> {
  /** Cerca gli indirizzi per il testo scritto (già senza spazi ai lati, almeno 3 caratteri). */
  readonly suggest =
    input.required<(query: string) => Observable<readonly FmcAddressSuggestion[]>>();
  readonly maxlength = input<number | null | undefined>(null);
  /** Il suggerimento scelto; il campo non cambia il proprio valore (vedi sopra). */
  readonly picked = output<FmcAddressSuggestion>();

  private readonly queries = new Subject<string>();
  private readonly suggestions = signal<readonly FmcAddressSuggestion[]>([]);
  private readonly loading = signal(false);
  protected readonly unavailable = signal(false);
  // Vero dopo una risposta di `suggest`, falso a ogni tasto e a ogni scelta: aprire l'elenco su un
  // indirizzo già scritto non è una ricerca finita senza risultati
  private readonly searched = signal(false);

  protected readonly unavailableId = computed(() => `${this.fieldId()}-unavailable`);
  protected readonly describedByAll = computed(
    () =>
      [this.describedBy(), this.unavailable() ? this.unavailableId() : '']
        .filter(Boolean)
        .join(' ') || null,
  );

  /** Il testo scritto, senza spazi ai lati: ciò che si cerca. */
  private readonly term = computed(() => (this.value() ?? '').trim());
  private readonly searchable = computed(() => this.term().length >= FMC_ADDRESS_MIN_LENGTH);

  protected readonly rows = computed<readonly FmcComboRow[]>(() =>
    this.suggestions().map((s) => ({ label: s.label })),
  );

  protected readonly popupMessage = computed(() => {
    if (this.unavailable() || !this.searchable()) return null;
    if (this.loading()) return this.searchTexts.loading;
    return this.searched() ? this.searchTexts.noResults : null;
  });

  protected readonly status = computed(() => {
    if (this.unavailable()) return this.searchTexts.unavailable;
    if (!this.popupVisible()) return '';
    return this.rows().length
      ? this.searchTexts.resultsAvailable.replace('{count}', String(this.rows().length))
      : (this.popupMessage() ?? '');
  });

  constructor() {
    super();
    // Ogni tasto riparte da capo: switchMap annulla sia l'attesa (timer) sia la richiesta in
    // corso, così una risposta lenta non sovrascrive quella dell'ultimo testo (A18). Sotto i 3
    // caratteri si risponde subito, senza attesa e senza chiamare `suggest`
    this.queries
      .pipe(
        switchMap((term) =>
          term.length < FMC_ADDRESS_MIN_LENGTH
            ? of(NONE)
            : timer(FMC_ADDRESS_DEBOUNCE_MS).pipe(
                switchMap(() =>
                  defer(() => this.suggest()(term)).pipe(
                    defaultIfEmpty([] as readonly FmcAddressSuggestion[]),
                    map((items): Result => ({ items, unavailable: false, searched: true })),
                    // Il servizio non risponde: il campo resta scrivibile, sotto un avviso
                    catchError(() => of<Result>({ items: [], unavailable: true, searched: true })),
                  ),
                ),
              ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        this.loading.set(false);
        this.suggestions.set(result.items);
        this.unavailable.set(result.unavailable);
        this.searched.set(result.searched);
        this.active.set(this.firstEnabled());
      });
  }

  protected typing(text: string): void {
    this.updateValue(text);
    this.open.set(true);
    const searchable = text.trim().length >= FMC_ADDRESS_MIN_LENGTH;
    // Le righe del testo precedente non valgono più per quello nuovo: via subito, così non si
    // vedono, non si scelgono con Invio e non si annunciano mentre la ricerca è in corso
    this.suggestions.set([]);
    this.searched.set(false);
    this.active.set(-1);
    // Troppo corto: via anche l'avviso del servizio
    if (!searchable) this.unavailable.set(false);
    this.loading.set(searchable);
    this.queries.next(text.trim());
  }

  protected choose(index: number): void {
    const suggestion = this.suggestions()[index];
    if (!suggestion) return;
    this.closeList();
    this.searched.set(false);
    // Una richiesta ancora in attesa non deve riaprire l'elenco dopo la scelta
    this.queries.next('');
    this.picked.emit(suggestion);
  }

  /** Il testo scritto è sempre valido: non c'è niente da decidere all'uscita. */
  protected settle(): void {
    return;
  }
}
