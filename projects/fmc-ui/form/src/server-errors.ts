// Errors of a `400` of DRF by path of the field, rows of nested serializers included (U33).
// Pure: no DOM and no Angular, so the metadata form and hand-written forms share it.

/** What `FmcServerErrors` needs to know about the form. */
export interface FmcServerErrorsOptions {
  /**
   * The fields the form shows: `name`, `contacts[].email`, `visits[].jobs[].price`,
   * `address.city`. An error anywhere else goes to `general`, so none is lost.
   */
  fields: readonly string[];
  /** Readable names by the same patterns (`contacts`, `contacts[].id`); without, the key. */
  labels?: Readonly<Record<string, string>>;
  /** How a general message names a row; `row` starts at 1. */
  rowLabel?: (list: string, row: number) => string;
}

/** Un errore di DRF (testo, lista, oggetto annidato) come un testo solo. */
export function fmcFlattenError(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(fmcFlattenError).filter(Boolean).join(' ');
  if (typeof value === 'object') {
    return Object.values(value as Record<string, unknown>)
      .map(fmcFlattenError)
      .filter(Boolean)
      .join(' ');
  }
  return String(value);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * The body of a `400` as messages by path (`contacts[2].email`). Immutable: keep it in a signal and
 * replace it when a field changes or a row is removed.
 *
 *     const errors = new FmcServerErrors(err.error, { fields: ['title', 'contacts[].email'] })
 *       .mapRows('contacts', sentRows); // rows sent → rows of the form
 *     errors.at('contacts[2].email'); // message or null
 */
export class FmcServerErrors {
  private placed = new Map<string, string>();
  private unplaced: string[] = [];

  constructor(
    body: unknown,
    private readonly options: FmcServerErrorsOptions,
  ) {
    this.read(body);
  }

  /** Messages with no field of the form, each with its readable place. */
  get general(): readonly string[] {
    return this.unplaced;
  }

  /** How many fields, rows and lists have a message. */
  get size(): number {
    return this.placed.size;
  }

  at(path: string): string | null {
    return this.placed.get(path) ?? null;
  }

  /** The message of a whole row (`non_field_errors` of the row). */
  row(list: string, index: number): string | null {
    return this.at(`${list}[${index}]`);
  }

  /** The message of a list as a whole. */
  list(list: string): string | null {
    return this.at(list);
  }

  /** Without the message of one path: its field has changed. */
  without(path: string): FmcServerErrors {
    if (!this.placed.has(path)) return this;
    const placed = new Map(this.placed);
    placed.delete(path);
    return this.copy(placed, this.unplaced);
  }

  /** A row of the form has been removed: its messages go, those of the rows after it move up. */
  removeRow(list: string, index: number): FmcServerErrors {
    return this.moveRows(list, (row) => (row === index ? null : row > index ? row - 1 : row));
  }

  /** A row of the form has moved: its messages follow it, and those of the rows it passes. */
  moveRow(list: string, from: number, to: number): FmcServerErrors {
    return this.moveRows(list, (row) => {
      if (row === from) return to;
      if (from < row && row <= to) return row - 1;
      if (to <= row && row < from) return row + 1;
      return row;
    });
  }

  /**
   * The index of an error is that of the row sent: `rows[sent]` is its index in the form. For rows
   * inside rows map the outer list first, then the inner one by its path in the form.
   */
  mapRows(list: string, rows: readonly number[]): FmcServerErrors {
    return this.moveRows(list, (row) => rows[row]);
  }

  /** `target` = the new index; `null` drops the message, `undefined` makes it general. */
  private moveRows(list: string, target: (row: number) => number | null | undefined) {
    const prefix = `${list}[`;
    const placed = new Map<string, string>();
    const general = [...this.unplaced];
    for (const [path, message] of this.placed) {
      if (!path.startsWith(prefix)) {
        placed.set(path, message);
        continue;
      }
      const end = path.indexOf(']', prefix.length);
      const next = target(Number(path.slice(prefix.length, end)));
      if (next === null) continue;
      if (next === undefined) general.push(`${this.readable(path)}: ${message}`);
      else placed.set(`${prefix}${next}${path.slice(end)}`, message);
    }
    return this.copy(placed, general);
  }

  private copy(placed: Map<string, string>, general: string[]): FmcServerErrors {
    const next = new FmcServerErrors(null, this.options);
    next.placed = placed;
    next.unplaced = general;
    return next;
  }

  private read(body: unknown): void {
    if (!isObject(body)) {
      const text = fmcFlattenError(body);
      if (text) this.unplaced.push(text);
      return;
    }
    for (const [key, value] of Object.entries(body)) {
      if (key === 'detail' || key === 'non_field_errors') {
        const text = fmcFlattenError(value);
        if (text) this.unplaced.push(text);
      } else {
        this.readField(value, key, key);
      }
    }
  }

  /** `path` has the indexes (`contacts[2].email`), `pattern` does not (`contacts[].email`). */
  private readField(value: unknown, path: string, pattern: string): void {
    const fields = this.options.fields;
    if (fields.some((f) => f.startsWith(`${pattern}[].`))) {
      this.readList(value, path, pattern);
    } else if (fields.some((f) => f.startsWith(`${pattern}.`))) {
      if (isObject(value)) this.readObject(value, path, pattern);
      else this.add(path, value);
    } else if (fields.includes(pattern)) {
      this.add(path, value);
    } else {
      const message = fmcFlattenError(value);
      if (message) this.unplaced.push(`${this.readable(path)}: ${message}`);
    }
  }

  /** A list of rows: `[{}, {…}]`, `{"2": {…}}`, or messages of the list as a whole. */
  private readList(value: unknown, path: string, pattern: string): void {
    const row = (item: unknown, index: number | string) => {
      const at = `${path}[${index}]`;
      if (isObject(item)) this.readObject(item, at, `${pattern}[]`);
      else this.add(at, item);
    };
    if (Array.isArray(value)) {
      value.forEach((item, index) =>
        typeof item === 'string' ? this.add(path, item) : row(item, index),
      );
    } else if (isObject(value)) {
      for (const [key, item] of Object.entries(value)) {
        if (/^\d+$/.test(key)) row(item, key);
        else this.add(path, item);
      }
    } else {
      this.add(path, value);
    }
  }

  private readObject(value: Record<string, unknown>, path: string, pattern: string): void {
    for (const [key, item] of Object.entries(value)) {
      if (key === 'non_field_errors') this.add(path, item);
      else this.readField(item, `${path}.${key}`, `${pattern}.${key}`);
    }
  }

  private add(path: string, value: unknown): void {
    const message = fmcFlattenError(value);
    if (!message) return;
    const before = this.placed.get(path);
    this.placed.set(path, before ? `${before} ${message}` : message);
  }

  /** `contacts[1].id` → `Contacts 2: ID`. */
  private readable(path: string): string {
    const { labels = {}, rowLabel = (list: string, row: number) => `${list} ${row}` } =
      this.options;
    let pattern = '';
    return path
      .split('.')
      .map((segment) => {
        const [, name, index] = /^(.*?)(?:\[(\d+)\])?$/.exec(segment)!;
        pattern += pattern ? `.${name}` : name;
        const label = labels[pattern] ?? name;
        if (index === undefined) return label;
        pattern += '[]';
        return rowLabel(label, Number(index) + 1);
      })
      .join(': ');
  }
}
