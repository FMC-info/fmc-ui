import type { Observable } from 'rxjs';
import type { FmcAddressSuggestion, FmcYearSpan } from '@fmc/ui/form';

/*
 * Tipi del form generato dai metadati `OPTIONS` di DRF (U04). I campi dei metadati si chiamano
 * come li scrive il backend (`read_only`, `help_text`, `max_length`...), con le chiavi che
 * `RelationalMetadata` di fmc-django aggiunge: i tipi non li rinominano.
 */

/** Una scelta di una select, come la dà il backend. */
export interface FmcFieldChoice {
  value: string | number | boolean;
  display_name: string;
}

/** Un campo descritto da `OPTIONS` (`actions.POST` o `actions.PUT`). */
export interface FmcFieldMeta {
  /** Tipo di DRF (`string`, `integer`, `decimal`, `boolean`, `date`, `datetime`, `choice`, `field`, `email`, `url`, `file upload`, `image upload`...) o quello del campo (`lines`, `opening_hours`). */
  type: string;
  required?: boolean;
  read_only?: boolean;
  label: string;
  help_text?: string;
  choices?: FmcFieldChoice[];
  /** Selezione multipla (FK multipla o scelta multipla). */
  multiple?: boolean;
  /** Valore di default del campo, per precompilare la creazione. */
  initial?: unknown;
  /** Il form può inviare `null` (svuotamento esplicito). */
  allow_null?: boolean;
  max_length?: number;
  min_length?: number;
  min_value?: number;
  max_value?: number;
  /** Of a `decimal`: digits in all and after the point, as DRF gives them. */
  max_digits?: number;
  decimal_places?: number;
  /** Dallo `style` del serializer: tipo di input HTML (`time`, `tel`, `url`, `password`, `year`, `year-month`, `month`). */
  input_type?: string;
  placeholder?: string;
  tooltip?: string;
  /** Attributo HTML `autocomplete` (un testo, `given-name`): non è l'`autocomplete` booleano di `FmcFormCell`. */
  autocomplete?: string;
  /** `full` = tutta la riga. */
  width?: string;
  /** Peso massimo del file, in byte. */
  max_size?: number;
  /** Formati ammessi (`image/*`, `.pdf,.docx`). */
  accept?: string;
  /** Proporzione (larghezza / altezza) imposta alle immagini. */
  aspect_ratio?: number;
  /** Il file salvato si può togliere. */
  clearable?: boolean;
  /** Of a list: what each item is. With `children` (a nested serializer, `many=True`) the field is a list of rows. */
  child?: FmcNestedMeta;
  /** Of a nested object: its fields. */
  children?: FmcFieldActions;
}

/** The `child` of a list in `OPTIONS`: DRF gives it no label. */
export type FmcNestedMeta = Omit<FmcFieldMeta, 'label'> & { label?: string };

/** I campi di un'azione: nome → descrizione, nell'ordine del serializer. */
export type FmcFieldActions = Record<string, FmcFieldMeta>;

/** Una sezione del form: `Meta.form_groups` del serializer (U23). */
export interface FmcFormGroupMeta {
  key: string;
  label: string;
  fields: string[];
}

/** La risposta a `OPTIONS`, per la parte che serve al form. */
export interface FmcFormMetadata {
  actions?: { POST?: FmcFieldActions; PUT?: FmcFieldActions };
  /** Solo se il serializer dichiara `form_groups`. */
  form_groups?: FmcFormGroupMeta[];
}

/** Valore di una scelta dato dal progetto (`options` di `FmcFormCell`). */
export interface FmcCellOption {
  value: string | number;
  label: string;
}

/** Campo attivo solo con un altro: un nome (il campo ha un valore) o il nome e il valore atteso. */
export type FmcEnableWhen = string | { field: string; equals: unknown };

/** Suggerimenti di indirizzo per un campo di testo; il pacchetto non conosce l'endpoint. */
export interface FmcAddressSearch {
  /** Cerca gli indirizzi per il testo scritto (`q => api.get('addresses/suggest/', { q })`). */
  suggest: (query: string) => Observable<readonly FmcAddressSuggestion[]>;
  /**
   * Da chiave del suggerimento a campo del form. Senza, ogni chiave riempie il campo con lo
   * stesso nome (`street`, `street_number`, `city`, `postal_code`, `province_name`) se esiste.
   */
  fill?: Record<string, string>;
}

/** Eccezioni di un campo, per nome (K02): larghezza, dipendenza, widget e scelte date dal progetto. */
export interface FmcFormCell {
  /** Colonne su 12 (1-12). Senza, 6 (12 per testi lunghi, file, orari, scelte multiple e `width: 'full'`). */
  span?: number;
  /** Il campo è attivo solo se l'altro ha un valore (o quello dato); spento è disabilitato e svuotato. */
  enableWhen?: FmcEnableWhen;
  /** Una FK con ricerca scrivibile (`fmc-autocomplete-field`) al posto della tendina. */
  autocomplete?: boolean;
  /** Campo di testo con suggerimenti di indirizzo; la voce scelta riempie gli altri campi. */
  addressSearch?: FmcAddressSearch;
  /** Esempio del valore atteso, al posto di quello dei metadati. */
  placeholder?: string;
  /** Elenco chiuso di valori: il campo diventa una tendina (es. le porte SMTP). */
  options?: readonly FmcCellOption[];
  /** `year-month` and `year`: the years around this one that can be chosen (`fmc-date-field`). */
  years?: FmcYearSpan;
  /** Text after an amount, inside its field (`€`, `h`): DRF does not say the unit. */
  suffix?: string;
  /** Il campo non si disegna ma resta nel form e nel corpo inviato (un valore fisso, `prefill`). */
  hidden?: boolean;
  /** Of a list of rows (a nested serializer, U33). */
  rows?: FmcRowsConfig;
  /**
   * A rule of the project, asked before sending and, after a send that failed, at every change:
   * the message (or messages) goes on the field and nothing is sent. `values` are those of the
   * controls of the form, or of the row. Not asked of a field off or with an error of its own.
   * Asked of the fields of a row (`rows.cells`), never of the cell of the list itself.
   */
  check?: (
    value: unknown,
    values: Readonly<Record<string, unknown>>,
  ) => string | readonly string[] | null;
}

/** What the page says about the rows of a list; everything is optional. */
export interface FmcRowsConfig {
  /** Exceptions of the fields of a row, by name (`span`, `suffix`...). No `dependencies` here. */
  cells?: Readonly<Record<string, FmcFormCell>>;
  /** The values of a new row, shaped like a record. */
  create?: () => Readonly<Record<string, unknown>>;
  /**
   * `false` = the row is not sent and its validators are off (an empty row). It gets the values of
   * the controls, and only of rows still to be created: a saved row is always sent, and so is a
   * new one with an error other than `required` (a text that is not a value is not an empty row).
   */
  include?: (row: Readonly<Record<string, unknown>>) => boolean;
  /** Fewest and most rows; without, `min_length` and `max_length` of the metadata. */
  min?: number;
  max?: number;
  /** Whether a row can be added (default yes). */
  canAdd?: boolean | ((rows: readonly Readonly<Record<string, unknown>>[]) => boolean);
  /** Whether this row can be removed (default yes). */
  canRemove?: boolean | ((row: Readonly<Record<string, unknown>>, index: number) => boolean);
  /** Text of the button that adds a row, instead of `addRow` of the texts. */
  addLabel?: string;
  /**
   * The title of the list only for screen readers, with no help nor «?»: for a page that draws its
   * own header inside `fmcFormRows`.
   */
  labelHidden?: boolean;
}

/** One row as `fmcBuildBody` reads it: the value of a list field is an array of these. */
export interface FmcRowData {
  /** The fields of this row (a saved secret or file differs from row to row). */
  fields: readonly FmcFormField[];
  /** Values of the controls; for a list inside the row, again an array of rows. */
  values: Readonly<Record<string, unknown>>;
  /** Of a saved row: sent back, so the backend knows which one it is. */
  id?: unknown;
}

/**
 * Told a save that ends after the form is gone, with its response: `saved` cannot tell it any more.
 * A text it returns is the second line of the message on screen, never a secret.
 */
export type FmcSavedAway = (response: unknown) => string | null | undefined | void;

/**
 * The name of the record from the values of the controls, as they are sent: for the message of a
 * save that ends after the form is gone. Empty = the first text of the form.
 */
export type FmcRecordNameOf = (
  values: Readonly<Record<string, unknown>>,
) => string | null | undefined;

/** Password of who acts (AU13), asked under the fields only while `when` says so or after the server asked it. */
export interface FmcFormOwnPassword {
  /** Key in the body and in the errors of the server (`current_password`). */
  name: string;
  label: string;
  /** Under the field when it is empty; a wrong password shows the message of the server. */
  requiredText: string;
  /** Read at every change of the form; `record` is `null` on create or copy. */
  when: (
    values: Readonly<Record<string, unknown>>,
    record: Readonly<Record<string, unknown>> | null,
  ) => boolean;
}

/**
 * Select a cascata: le scelte di `field` si ricaricano da un endpoint quando cambia uno dei campi
 * `dependsOn`. Una richiesta nuova annulla quella precedente (A18).
 */
export interface FmcFieldDependency {
  /** Il campo di cui si ricalcolano le scelte. */
  field: string;
  /** I campi che lo pilotano. */
  dependsOn: readonly string[];
  /** Risorsa da interrogare coi valori attuali del form; `null` = dipendenze non ancora valorizzate. */
  source: (values: Record<string, unknown>) => {
    path: string;
    params?: Record<string, string | number>;
  } | null;
  /**
   * Una riga dell'API → una scelta. `any` (eccezione A11): lo scheletro non sa niente delle righe
   * della risorsa, e un tipo fisso farebbe fallire `row.name` nel codice del progetto.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  map: (row: any) => FmcCellOption;
  /** Testo della voce vuota finché le dipendenze non sono valorizzate. */
  waitingHint?: string;
  /** Testo della voce vuota quando l'endpoint non restituisce niente. */
  emptyHint?: string;
}

/** Il tipo di widget con cui si disegna un campo (S10: un componente per ogni tipo). */
export type FmcFieldKind =
  | 'checkbox'
  | 'select'
  | 'autocomplete'
  | 'multiselect'
  | 'number'
  | 'textarea'
  | 'date'
  | 'time'
  | 'text'
  | 'password'
  | 'address'
  | 'file'
  | 'hours'
  /** A list of nested objects: a `FormArray` of rows (U33). */
  | 'rows'
  /** One nested object: not drawn and not sent. */
  | 'nested';

/** Un campo pronto per il form: metadati più ciò che il form ha deciso. */
export interface FmcFormField {
  name: string;
  meta: FmcFieldMeta;
  kind: FmcFieldKind;
  /** Obbligatorio davvero: un segreto già salvato, un file già salvato e un campo nascosto non lo sono. */
  required: boolean;
  /** Visibile ma non modificabile da questo utente, mai inviato. */
  locked: boolean;
  hidden: boolean;
  /** Valore iniziale del controllo, già nella forma che il campo si aspetta. */
  initial: unknown;
  /** Segreto in sola scrittura: `true` = salvato, `false` = non ancora, `null` = non è un segreto. */
  secretSet: boolean | null;
  /** Indirizzo del file già salvato, per l'anteprima. */
  currentFile: string | null;
  span: number;
  /** Scelte del campo (dai metadati, dal progetto o dalla cascata). */
  choices: FmcFieldChoice[];
  /** Only for `rows`: what a row is made of. */
  rows?: {
    children: FmcFieldActions;
    config: FmcRowsConfig;
    min: number | null;
    max: number | null;
  };
}

/** Il corpo da inviare: JSON, o `FormData` se c'è un file da caricare (D13). */
export interface FmcBuiltBody {
  body: Record<string, unknown> | FormData;
  multipart: boolean;
  /** Lists of rows that this `FormData` cannot carry as they are: do not send it. */
  unsent?: string[];
}

/** Errori del server divisi fra i campi disegnati e il messaggio generale. */
export interface FmcSplitErrors {
  /** Messaggio per campo disegnato. */
  byField: Record<string, string>;
  /** Errori annidati dei campi che li vogliono così (gli orari: giorno → testi). */
  nested: Record<string, unknown>;
  /** Messaggi del form intero: `detail`, `non_field_errors` e i campi non disegnati. */
  general: string[];
}
