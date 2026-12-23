import { Validators, type ValidatorFn } from '@angular/forms';
import {
  fmcFlattenError,
  fmcFold,
  type FmcAddressSuggestion,
  type FmcDateMode,
} from '@fmc/ui/form';
import type {
  FmcBuiltBody,
  FmcFieldChoice,
  FmcFieldKind,
  FmcFieldMeta,
  FmcFormCell,
  FmcFormField,
  FmcFormGroupMeta,
  FmcFormMetadata,
  FmcRowData,
  FmcSplitErrors,
} from './meta-types';

// The class of the errors lives with the fields, so a hand-written form does not load this one
export { FmcServerErrors, fmcFlattenError, type FmcServerErrorsOptions } from '@fmc/ui/form';

/*
 * Logica del form dei metadati, in funzioni pure (niente DOM, niente HTTP): il componente le
 * chiama e i test le provano da sole. Ordine: quale widget per ogni campo, campi pronti,
 * validatori, sezioni, campi attivi, corpo da inviare, errori del server, indirizzo.
 */

type Rec = Record<string, unknown>;

/** Colonne della griglia. */
export const FMC_META_COLUMNS = 12;
/** Colonne di un campo senza `span`: due per riga. */
export const FMC_META_DEFAULT_SPAN = 6;
/** Chiave della sezione di un form senza `form_groups`. */
export const FMC_META_MAIN_SECTION = 'main';
/** Chiave della sezione, senza titolo, dei campi che nessun gruppo cita. */
export const FMC_META_OTHER_SECTION = '_other';
/**
 * Il parametro con cui si rimanda il corpo dopo un `409`. Non è un contratto di fmc-django, che ha
 * solo l'eccezione `ConfirmationRequired` (409 con `detail`): è la convenzione che il backend del
 * progetto deve seguire. Il form legge `detail` e, facoltativo, `conflicts` dal corpo del 409 e,
 * alla conferma, rimanda lo stesso corpo con `confirm` (JSON `true`, in `FormData` il testo
 * `'true'`); il backend deve leggerlo e, se c'è, saltare il controllo che ha risposto 409.
 */
export const FMC_META_CONFIRM_FIELD = 'confirm';

/** Tipo di input HTML di un campo: dichiarato dal backend, altrimenti ricavato dal tipo. */
export function fmcInputType(meta: FmcFieldMeta): string {
  if (meta.input_type) return meta.input_type;
  switch (meta.type) {
    case 'url':
    case 'email':
    case 'date':
    case 'time':
      return meta.type;
    case 'datetime':
      return 'datetime-local';
    default:
      return 'text';
  }
}

/** Modo della data dichiarato dal backend con `input_type` (solo anno, anno e mese, solo mese). */
export function fmcDateMode(meta: FmcFieldMeta): FmcDateMode {
  const type = meta.input_type;
  return type === 'year' || type === 'year-month' || type === 'month' ? type : 'date';
}

/**
 * Quale widget disegna un campo. Il nome conta solo per `password` (i metadati non dicono
 * «password»); le eccezioni del progetto (`cell`) vincono sui metadati: `options` fa una tendina,
 * `autocomplete` una FK scrivibile, `addressSearch` un campo indirizzo. `cascade` = il campo ha
 * le scelte da una dipendenza, anche se i metadati non le hanno ancora.
 */
export function fmcFieldKind(
  name: string,
  meta: FmcFieldMeta,
  cell: FmcFormCell | undefined = undefined,
  cascade = false,
  secret = false,
): FmcFieldKind {
  if (meta.type === 'opening_hours') return 'hours';
  // A nested serializer (U33): many of them are rows; one alone is not drawn
  if (meta.child?.children) return 'rows';
  if (meta.children || meta.type === 'nested object') return 'nested';
  // Una voce per riga: testo su più righe
  if (meta.type === 'lines') return 'textarea';
  // Data a select (anno, mese) dichiarata dal backend: vale anche su un campo intero o di testo
  if (fmcDateMode(meta) !== 'date') return 'date';
  if (meta.multiple) return 'multiselect';
  if (meta.type === 'boolean') return 'checkbox';
  if (secret || meta.input_type === 'password' || name === 'password') return 'password';
  // Anche con l'elenco vuoto: la select a cascata lo svuota finché manca il campo che la pilota
  if (Array.isArray(meta.choices) || cell?.options?.length || cascade) {
    return cell?.autocomplete ? 'autocomplete' : 'select';
  }
  if (cell?.addressSearch) return 'address';
  if (meta.type === 'integer' || meta.type === 'decimal' || meta.type === 'float') return 'number';
  if (meta.type.includes('upload')) return 'file';
  if (meta.type === 'string' && !meta.max_length) return 'textarea';
  const input = fmcInputType(meta);
  if (input === 'date' || input === 'datetime-local') return 'date';
  if (input === 'time') return 'time';
  return 'text';
}

/** Le colonne di un campo: quelle del progetto (1-12), altrimenti 12 per i campi larghi e 6 per gli altri. */
export function fmcSpan(kind: FmcFieldKind, meta: FmcFieldMeta, cell?: FmcFormCell): number {
  const given = cell?.span;
  if (given != null && Number.isFinite(given)) {
    return Math.min(FMC_META_COLUMNS, Math.max(1, Math.floor(given)));
  }
  const wide: readonly FmcFieldKind[] = [
    'textarea',
    'multiselect',
    'file',
    'hours',
    'checkbox',
    'rows',
  ];
  return wide.includes(kind) || meta.width === 'full' ? FMC_META_COLUMNS : FMC_META_DEFAULT_SPAN;
}

/**
 * Decimals of the amount field (U36): a `decimal` with `decimal_places`, as DRF declares it.
 * `null` for the other numbers, and for a decimal without them: its digits must all stay.
 */
export function fmcAmountDecimals(meta: FmcFieldMeta): number | null {
  const places = meta.decimal_places;
  return meta.type === 'decimal' && places != null && Number.isInteger(places) && places >= 0
    ? places
    : null;
}

/** Limits of a number: `min_value`, `max_value` and what `max_digits` of a decimal has room for. */
export function fmcNumberLimits(meta: FmcFieldMeta): { min: number | null; max: number | null } {
  let min = meta.min_value ?? null;
  let max = meta.max_value ?? null;
  const places = fmcAmountDecimals(meta);
  if (places == null || meta.max_digits == null) return { min, max };
  const whole = meta.max_digits - places;
  // Beyond 15 digits a number cannot be compared: the field stops there by itself
  if (whole >= 0 && meta.max_digits > 0 && meta.max_digits <= 15) {
    // Written and read, not computed: the same number the field reads from «9999,99»
    const limit = Number(`${'9'.repeat(whole) || '0'}.${'9'.repeat(places) || '0'}`);
    min = min == null ? -limit : Math.max(min, -limit);
    max = max == null ? limit : Math.min(max, limit);
  }
  return { min, max };
}

/** Data/ora ISO del backend → valore per `datetime-local` (`2026-06-19T14:30`), senza fuso. */
export function fmcIsoToLocal(iso: string): string {
  const m = iso.match(/(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}` : iso;
}

/** Il valore vuoto di un campo: quello a cui lo riporta un `enableWhen` che si spegne. */
export function fmcEmptyValue(kind: FmcFieldKind): unknown {
  switch (kind) {
    case 'checkbox':
      return false;
    case 'multiselect':
    case 'rows':
      return [];
    case 'text':
    case 'textarea':
    case 'password':
    case 'address':
      return '';
    default:
      return null;
  }
}

/** Il valore iniziale del controllo nella forma che il campo si aspetta (select: stringhe, numeri: number...). */
function initialValue(
  name: string,
  meta: FmcFieldMeta,
  kind: FmcFieldKind,
  src: Rec | null,
  secret: boolean,
): unknown {
  // Un segreto o una password non si precompilano mai, qualunque cosa arrivi dal record (D38)
  if (secret || kind === 'password') return '';
  let value: unknown = src ? src[name] : meta.initial;
  // FK: il record espone l'oggetto annidato (`team`), non `team_id`
  if (src && value == null && name.endsWith('_id')) {
    const nested = src[name.slice(0, -3)];
    if (nested && typeof nested === 'object') value = (nested as Rec)['id'];
  }
  const empty = value == null || value === '';
  switch (kind) {
    case 'checkbox':
      return value === true || value === 'true';
    case 'select':
    case 'autocomplete':
      return empty ? null : String(value);
    case 'multiselect':
      return Array.isArray(value)
        ? value.map((item) =>
            item && typeof item === 'object' ? String((item as Rec)['id']) : String(item),
          )
        : [];
    case 'number': {
      const n = empty ? NaN : Number(value);
      return Number.isNaN(n) ? null : n;
    }
    case 'date': {
      if (empty) return null;
      const mode = fmcDateMode(meta);
      if (mode === 'year' || mode === 'month') {
        const n = Number(value);
        return Number.isNaN(n) ? null : n;
      }
      // Anno e mese: `YYYY-MM`, il giorno lo rimette fmcBuildBody se il campo è una data
      if (mode === 'year-month') return String(value).slice(0, 7);
      return meta.type === 'datetime' ? fmcIsoToLocal(String(value)) : String(value);
    }
    case 'time':
      return empty ? null : String(value);
    case 'file':
      // Il valore è il File scelto nel campo, mai quello salvato (si vede in anteprima)
      return null;
    case 'hours':
      return empty ? null : value;
    case 'rows':
      // The rows of the record: the form makes a group of controls of each one
      return Array.isArray(value) ? value : [];
    default:
      return empty ? '' : String(value);
  }
}

export interface FmcBuildOptions {
  metadata: FmcFormMetadata;
  /** Modifica di un record (usa `actions.PUT`, con ripiego su `POST`) o creazione. */
  editing: boolean;
  /** Il record da modificare. */
  record?: Rec | null;
  /** Valori per precompilare una creazione (copia di un record). */
  prefill?: Rec | null;
  cells?: Record<string, FmcFormCell>;
  /** Campi visibili ma non modificabili da questo utente. */
  locked?: readonly string[];
  /** Campi le cui scelte arrivano da una dipendenza. */
  cascade?: ReadonlySet<string>;
  /** Told why a nested field is left out. */
  warn?: (message: string) => void;
}

/**
 * I campi del form dai metadati: solo i scrivibili, nell'ordine del serializer, ciascuno con il
 * suo widget, valore iniziale, larghezza e obbligatorietà reale. Un segreto in sola scrittura è un
 * campo con `<campo>_set` booleano nel record.
 */
export function fmcBuildFields(options: FmcBuildOptions): FmcFormField[] {
  const { metadata, editing } = options;
  const cells = options.cells ?? {};
  const record = options.record ?? null;
  const src = record ?? options.prefill ?? null;
  const actions = (editing ? metadata.actions?.PUT : null) ?? metadata.actions?.POST ?? {};
  const fields: FmcFormField[] = [];
  for (const [name, base] of Object.entries(actions)) {
    if (base.read_only) continue;
    const cell = cells[name];
    // Con un elenco dato dal progetto il campo si comporta come una scelta
    const meta: FmcFieldMeta = cell?.options?.length
      ? {
          ...base,
          choices: cell.options.map((o) => ({ value: o.value, display_name: o.label })),
        }
      : base;
    const flag = record?.[`${name}_set`];
    const secretSet = typeof flag === 'boolean' ? flag : null;
    const kind = fmcFieldKind(
      name,
      meta,
      cell,
      options.cascade?.has(name) ?? false,
      secretSet !== null,
    );
    if (kind === 'nested') {
      options.warn?.(`fmc-meta-form: "${name}" is one nested object, it is not drawn nor sent.`);
      continue;
    }
    // Without the list in the record an empty one would be sent, and every saved row deleted
    if (kind === 'rows' && editing && record?.[name] === undefined) {
      options.warn?.(
        `fmc-meta-form: the record has no "${name}", its rows are not drawn nor sent.`,
      );
      continue;
    }
    const rows =
      kind === 'rows'
        ? {
            children: meta.child!.children!,
            config: cell?.rows ?? {},
            min: cell?.rows?.min ?? meta.min_length ?? null,
            max: cell?.rows?.max ?? meta.max_length ?? null,
          }
        : undefined;
    const hidden = !!cell?.hidden;
    const file = record?.[`${name}_url`] ?? record?.[name];
    const currentFile = kind === 'file' && file && typeof file === 'string' ? file : null;
    const multi = kind === 'checkbox' || kind === 'multiselect';
    fields.push({
      name,
      meta,
      kind,
      // Senza `<campo>_set` in modifica non si sa se la password c'è, e una vuota non parte mai
      // (resta quella salvata): obbligatoria renderebbe il form non valido per sempre. Con
      // `<campo>_set` falso, invece, manca davvero e serve
      // A list is «required» by DRF when the key must be there: the mark is for a minimum of rows
      required: rows
        ? !hidden && (rows.min ?? 0) > 0
        : !!meta.required &&
          !hidden &&
          !multi &&
          secretSet !== true &&
          !currentFile &&
          !(editing && kind === 'password' && secretSet === null),
      locked: !!options.locked?.includes(name),
      hidden,
      initial: initialValue(name, meta, kind, src, secretSet !== null),
      secretSet,
      currentFile,
      span: fmcSpan(kind, meta, cell),
      choices: meta.choices ?? [],
      ...(rows ? { rows } : {}),
    });
  }
  return fields;
}

/** Gli stessi controlli del backend, letti dai metadati: il messaggio lo sceglie il campo. */
export function fmcValidators(field: FmcFormField): ValidatorFn[] {
  const { meta, kind } = field;
  const validators: ValidatorFn[] = [];
  // The limits of a list of rows are its buttons and the answer of the server
  if (kind === 'rows') return validators;
  if (field.required) validators.push(Validators.required);
  const text = kind === 'text' || kind === 'textarea' || kind === 'password' || kind === 'address';
  if (text && meta.max_length) validators.push(Validators.maxLength(meta.max_length));
  if (text && meta.min_length) validators.push(Validators.minLength(meta.min_length));
  if (kind === 'text' && meta.type === 'email') validators.push(Validators.email);
  if (kind === 'number') {
    const { min, max } = fmcNumberLimits(meta);
    if (min != null) validators.push(Validators.min(min));
    if (max != null) validators.push(Validators.max(max));
  }
  return validators;
}

/** Una sezione del form. */
export interface FmcSection {
  key: string;
  label: string | null;
  note: string | null;
  fields: FmcFormField[];
}

/**
 * Le sezioni, solo da `form_groups` (U23): un gruppo per ciascuno, nel suo ordine e con i campi
 * nel suo ordine; in coda, senza titolo, i campi che nessun gruppo cita, così non se ne perde
 * nessuno. Un gruppo senza campi disegnati non c'è, salvo quelli in `keep` (hanno un contenuto
 * proprio della pagina). Senza gruppi, una sola sezione nell'ordine dei metadati. I campi
 * `hidden` non stanno in nessuna sezione.
 */
export function fmcSections(
  fields: readonly FmcFormField[],
  groups: readonly FmcFormGroupMeta[] | null | undefined,
  notes: Readonly<Record<string, string>> = {},
  keep: ReadonlySet<string> = new Set(),
): FmcSection[] {
  const drawn = fields.filter((f) => !f.hidden);
  const note = (key: string) => notes[key]?.trim() || null;
  if (!groups?.length) {
    return drawn.length || keep.has(FMC_META_MAIN_SECTION)
      ? [
          {
            key: FMC_META_MAIN_SECTION,
            label: null,
            note: note(FMC_META_MAIN_SECTION),
            fields: drawn,
          },
        ]
      : [];
  }
  const byName = new Map(drawn.map((f) => [f.name, f]));
  const used = new Set<string>();
  const out: FmcSection[] = [];
  for (const group of groups) {
    const inGroup: FmcFormField[] = [];
    for (const name of group.fields) {
      const field = byName.get(name);
      if (!field || used.has(name)) continue; // assente, in sola lettura o già in un altro gruppo
      used.add(name);
      inGroup.push(field);
    }
    if (inGroup.length || keep.has(group.key)) {
      out.push({ key: group.key, label: group.label, note: note(group.key), fields: inGroup });
    }
  }
  const rest = drawn.filter((f) => !used.has(f.name));
  if (rest.length) {
    out.push({ key: FMC_META_OTHER_SECTION, label: null, note: null, fields: rest });
  }
  return out;
}

/**
 * Due valori di un controllo sono lo stesso valore: uguali, o liste e oggetti con lo stesso
 * contenuto. Un file è sempre per identità (un file nuovo è un cambio anche se si chiama come prima).
 */
export function fmcSameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (a instanceof Blob || b instanceof Blob) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Un valore «c'è»: non vuoto, non falso, non una lista vuota (lo zero conta). */
export function fmcHasValue(value: unknown): boolean {
  if (value == null || value === '' || value === false) return false;
  return !(Array.isArray(value) && value.length === 0);
}

/**
 * Quali campi con un `enableWhen` sono attivi adesso (`true`) o spenti. Un nome vuol dire «l'altro
 * campo ha un valore»; `{ field, equals }` «l'altro campo vale quel valore» (confrontati come testo,
 * così `'5'` della select e `5` del progetto coincidono). I campi senza regola non compaiono.
 */
export function fmcEnabledFields(
  cells: Readonly<Record<string, FmcFormCell>>,
  values: Readonly<Record<string, unknown>>,
): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const [name, cell] of Object.entries(cells)) {
    const rule = cell.enableWhen;
    if (!rule) continue;
    if (typeof rule === 'string') {
      out[name] = fmcHasValue(values[rule]);
    } else {
      const gate = values[rule.field];
      out[name] = gate == null ? rule.equals == null : String(gate) === String(rule.equals);
    }
  }
  return out;
}

/** Il valore da mandare per una scelta: quello originale del backend (un id numerico resta numero). */
function originalChoice(choices: readonly FmcFieldChoice[], value: unknown): unknown {
  return choices.find((c) => String(c.value) === String(value))?.value ?? value;
}

const OMIT = Symbol('omit');

/** Il valore di un campo nel corpo JSON, o `OMIT` se non va inviato. */
function bodyValue(field: FmcFormField, raw: unknown): unknown {
  const { meta, kind } = field;
  // Vuoto di un campo che non è testo: `null` se il backend lo ammette, altrimenti non si invia
  const empty = () => (meta.allow_null ? null : OMIT);
  switch (kind) {
    case 'file':
      // File scelto: va a parte. `''` = togliere il file salvato; `null` = invariato
      return raw === '' ? null : OMIT;
    case 'checkbox':
      return raw === true;
    case 'multiselect':
      return Array.isArray(raw) ? raw.map((v) => originalChoice(field.choices, v)) : [];
    case 'select':
    case 'autocomplete':
      return raw == null || raw === '' ? empty() : originalChoice(field.choices, raw);
    case 'number':
    case 'time':
    case 'hours':
      return raw == null || raw === '' ? empty() : raw;
    case 'date': {
      if (raw == null || raw === '') return empty();
      // Anno e mese su una data: il backend vuole il giorno intero
      if (
        fmcDateMode(meta) === 'year-month' &&
        meta.type === 'date' &&
        /^\d{4}-\d{2}$/.test(String(raw))
      ) {
        return `${raw}-01`;
      }
      return raw;
    }
    default:
      // Password o segreto lasciati vuoti: non si mandano mai, così il valore salvato resta com'è
      // (con o senza `<campo>_set`, D38)
      if ((field.kind === 'password' || field.secretSet !== null) && (raw == null || raw === '')) {
        return OMIT;
      }
      return raw == null ? '' : raw;
  }
}

/** The writable values of the form or of a row; a chosen file stays a `File` where it is. */
function bodyObject(
  fields: readonly FmcFormField[],
  values: Readonly<Record<string, unknown>>,
  skip?: ReadonlySet<string>,
): Rec {
  const out: Rec = {};
  for (const field of fields) {
    if (field.locked || skip?.has(field.name)) continue;
    const raw = values[field.name];
    if (field.kind === 'file' && raw instanceof File) {
      out[field.name] = raw;
    } else if (field.kind === 'rows') {
      // A list without a value is not sent: an empty one would delete the saved rows
      if (raw === undefined) continue;
      out[field.name] = ((raw ?? []) as FmcRowData[]).map((row) => ({
        ...(row.id == null ? {} : { id: row.id }),
        ...bodyObject(row.fields, row.values),
      }));
    } else {
      const value = bodyValue(field, raw);
      if (value !== OMIT) out[field.name] = value;
    }
  }
  return out;
}

function hasFile(value: unknown): boolean {
  if (value instanceof File) return true;
  if (Array.isArray(value)) return value.some(hasFile);
  return isPlainObject(value) && Object.values(value).some(hasFile);
}

/**
 * The key of a value in `FormData`. A row is `contacts[0]email`, and `visits[0]jobs[0]note` for a
 * row inside a row: the format DRF reads (`rest_framework.utils.html.parse_html_list`).
 */
function appendValue(form: FormData, name: string, value: unknown): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      if (!isPlainObject(item)) form.append(name, String(item));
      else {
        for (const [key, inner] of Object.entries(item)) {
          appendValue(form, `${name}[${index}]${key}`, inner);
        }
      }
    });
  } else if (value instanceof File) {
    form.append(name, value);
  } else if (value === null) {
    form.append(name, '');
  } else if (typeof value === 'object') {
    form.append(name, JSON.stringify(value));
  } else {
    form.append(name, String(value));
  }
}

/**
 * What `FormData` cannot say of a list of rows: that it has been emptied (no key at all means «not
 * sent»), a row with no key, and more than one value of a multiple choice inside a row (DRF keeps
 * the last one).
 */
function lossyRows(field: FmcFormField, rows: readonly FmcRowData[]): boolean {
  if (!rows.length) return Array.isArray(field.initial) && field.initial.length > 0;
  return rows.some((row) => {
    const sent = bodyObject(row.fields, row.values);
    if (row.id == null && !Object.values(sent).some((v) => !Array.isArray(v) || v.length)) {
      return true;
    }
    return row.fields.some((inner) => {
      const value = sent[inner.name];
      if (inner.kind === 'multiselect') return Array.isArray(value) && value.length > 1;
      const rows = row.values[inner.name] as FmcRowData[] | undefined;
      return inner.kind === 'rows' && rows !== undefined && lossyRows(inner, rows);
    });
  });
}

/**
 * Il corpo da inviare. I campi `skip` (bloccati per questo utente) non partono mai: decide il
 * backend. JSON, o `FormData` se c'è un file da caricare (D13): lì le liste ripetono la chiave, gli
 * oggetti (gli orari) vanno come testo JSON, `null` come testo vuoto (DRF lo legge come `null`) e il
 * file da togliere è `''`. `confirm` aggiunge la conferma che il backend ha chiesto con un `409`.
 * The value of a list of rows (U33) is an array of `FmcRowData`: the rows to send, in order.
 *
 * Limite del multipart: una lista vuota non scrive nessuna chiave, e DRF su un PATCH multipart
 * legge «chiave assente» come «campo non inviato» (`ManyRelatedField` e `MultipleChoiceField` non
 * hanno un modo per dire «lista vuota» in un form HTML). Quindi una selezione multipla svuotata
 * non si salva finché nello stesso invio c'è un file: in JSON sì.
 */
export function fmcBuildBody(
  fields: readonly FmcFormField[],
  values: Readonly<Record<string, unknown>>,
  options: {
    skip?: ReadonlySet<string>;
    confirm?: boolean;
    /** Keys that are not fields of the form (the password of who acts). */
    extra?: Readonly<Record<string, string>>;
  } = {},
): FmcBuiltBody {
  const json: Rec = { ...options.extra, ...bodyObject(fields, values, options.skip) };
  if (!hasFile(json)) {
    if (options.confirm) json[FMC_META_CONFIRM_FIELD] = true;
    return { body: json, multipart: false };
  }
  const form = new FormData();
  // The files of the form go last
  const entries = Object.entries(json);
  for (const [name, value] of entries) {
    if (!(value instanceof File)) appendValue(form, name, value);
  }
  for (const [name, value] of entries) {
    if (value instanceof File) appendValue(form, name, value);
  }
  if (options.confirm) form.append(FMC_META_CONFIRM_FIELD, 'true');
  const unsent = fields
    .filter((f) => f.kind === 'rows' && !f.locked && !options.skip?.has(f.name))
    .filter((f) => values[f.name] !== undefined)
    .filter((f) => lossyRows(f, (values[f.name] ?? []) as FmcRowData[]))
    .map((f) => f.name);
  return { body: form, multipart: true, ...(unsent.length ? { unsent } : {}) };
}

/** Un oggetto semplice, come lo dà `JSON.parse`: non un `ProgressEvent`, un `Blob` o un `Error`. */
function isPlainObject(value: unknown): value is Rec {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * La parte della risposta di errore che si può mostrare all'utente, o `null` (allora vale il testo
 * generico di «non si è potuto salvare»). Solo i 4xx hanno un corpo scritto per chi compila il form:
 * un `400` di DRF (oggetto semplice `{ campo: [messaggi] }`, o la lista di messaggi di un
 * `ValidationError` senza campo); per gli altri 4xx (403, 404...) solo il `detail` testuale.
 * Stato 0 (rete: il corpo è un `ProgressEvent`) e 5xx (spesso HTML o testo del proxy) non mostrano
 * mai il loro corpo. Il risultato si passa a `fmcSplitServerErrors`.
 */
export function fmcServerErrorBody(status: number | undefined, data: unknown): unknown {
  if (status == null || status < 400 || status >= 500) return null;
  if (status === 400) return isPlainObject(data) || Array.isArray(data) ? data : null;
  const detail = isPlainObject(data) ? data['detail'] : null;
  return typeof detail === 'string' && detail.trim() ? { detail } : null;
}

/**
 * Divide il corpo di un `400` di DRF (`{ campo: [messaggi] }`): chi ha un campo disegnato lo
 * mostra sotto di lui (U04); `detail`, `non_field_errors` e i campi non disegnati vanno nel
 * messaggio generale (questi ultimi con l'etichetta davanti). I campi in `nestedFields` (gli
 * orari) tengono l'oggetto così com'è. Il corpo da dividere lo sceglie `fmcServerErrorBody`: questa
 * funzione mostra tutto ciò che riceve, anche un testo.
 */
export function fmcSplitServerErrors(
  data: unknown,
  drawn: ReadonlySet<string>,
  labels: Readonly<Record<string, string>> = {},
  nestedFields: ReadonlySet<string> = new Set(),
): FmcSplitErrors {
  const out: FmcSplitErrors = { byField: {}, nested: {}, general: [] };
  if (data == null || typeof data !== 'object' || Array.isArray(data)) {
    const text = fmcFlattenError(data);
    if (text) out.general.push(text);
    return out;
  }
  for (const [key, value] of Object.entries(data as Rec)) {
    if (
      nestedFields.has(key) &&
      drawn.has(key) &&
      value &&
      typeof value === 'object' &&
      !Array.isArray(value)
    ) {
      out.nested[key] = { ...(value as Rec) };
      continue;
    }
    const message = fmcFlattenError(value);
    if (!message) continue;
    if (key === 'detail' || key === 'non_field_errors') out.general.push(message);
    else if (drawn.has(key)) out.byField[key] = message;
    else out.general.push(`${labels[key] ?? key}: ${message}`);
  }
  return out;
}

/**
 * Cosa scrivere negli altri campi quando si sceglie un suggerimento di indirizzo. `fill` mappa
 * chiave del suggerimento → campo; senza, ogni chiave va nel campo con lo stesso nome (se c'è).
 * I campi disabilitati dalla regola o bloccati non si toccano; una select o una FK riceve il valore
 * della scelta che ha quel testo (senza badare ad accenti e maiuscole), e se non c'è resta com'era.
 * Un valore vuoto (il civico di una via) svuota il campo: l'indirizzo è nuovo.
 */
export function fmcAddressFill(
  suggestion: FmcAddressSuggestion,
  fields: readonly FmcFormField[],
  fill?: Readonly<Record<string, string>>,
  skip: ReadonlySet<string> = new Set(),
): Record<string, string> {
  const byName = new Map(fields.map((f) => [f.name, f]));
  const out: Record<string, string> = {};
  for (const [key, raw] of Object.entries(suggestion)) {
    if (key === 'label' || typeof raw !== 'string') continue;
    const target = fill ? fill[key] : key;
    const field = target ? byName.get(target) : undefined;
    if (!field || field.locked || skip.has(field.name)) continue;
    if (field.kind === 'select' || field.kind === 'autocomplete') {
      const wanted = fmcFold(raw);
      const choice = field.choices.find((c) => fmcFold(String(c.display_name)) === wanted);
      if (choice) out[field.name] = String(choice.value);
      continue;
    }
    if (field.kind === 'text' || field.kind === 'textarea' || field.kind === 'address') {
      out[field.name] = raw;
    }
  }
  return out;
}

/** Le scelte senza ripetizioni (per valore), nell'ordine in cui arrivano. */
export function fmcDedupeChoices<T extends { value: string | number | boolean }>(
  choices: readonly T[],
): T[] {
  const seen = new Set<string>();
  return choices.filter((c) => {
    const key = String(c.value);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Aiuto e fumetto di un campo. Un segreto già salvato dice sotto il campo «salvato, lascia vuoto
 * per tenerlo» e sposta l'aiuto dei metadati nel fumetto: lo stato conta di più.
 */
export function fmcFieldHelp(
  field: FmcFormField,
  secretSavedText: string,
): { help: string | null; tooltip: string | null } {
  const help = field.meta.help_text?.trim() || null;
  const tooltip = field.meta.tooltip?.trim() || null;
  if (field.secretSet !== true) return { help, tooltip };
  return { help: secretSavedText, tooltip: [tooltip, help].filter(Boolean).join('\n') || null };
}
