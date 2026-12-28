// The controls of the metadata form and of its nested rows (U33): no DOM and no HTTP, only forms
// and signals. A row is a small form of its own, built like the form that holds it.
import { signal } from '@angular/core';
import {
  FormArray,
  FormControl,
  FormGroup,
  Validators,
  type AbstractControl,
} from '@angular/forms';
import type { FmcId } from '@fmc/ui/http';
import { Subscription } from 'rxjs';
import {
  fmcBuildBody,
  fmcBuildFields,
  fmcEmptyValue,
  fmcEnabledFields,
  fmcIsoToLocal,
  fmcSameValue,
  fmcValidators,
} from './meta-logic';
import type {
  FmcFieldActions,
  FmcFormCell,
  FmcFormField,
  FmcRowData,
  FmcRowsConfig,
} from './meta-types';

type Rec = Record<string, unknown>;
type Cells = Readonly<Record<string, FmcFormCell>>;

/** Fields, their controls and the lists among them: the whole form, or one row. */
export interface Scope {
  fields: FmcFormField[];
  group: FormGroup;
  lists: ReadonlyMap<string, RowsList>;
  /** Applies the `enableWhen` of these fields again, after what enables them all. */
  rules: () => void;
}

export interface Row extends Scope {
  /** Stable while the form lives: ids and `track`. */
  key: number;
  /** Of a saved row. */
  id: FmcId | null;
  list: RowsList;
  cells: Cells;
  /** On the server: of the record, or stored by a save. Only its removal takes it away. */
  saved: boolean;
  /** It goes in the body; a row that does not is not validated either. */
  included: boolean;
  /** Values at the last change, to know which field changed. */
  last: Rec;
  wiring: Subscription;
}

export interface RowsHooks {
  /** Values have changed: the messages of the server at these paths no longer hold. */
  changed: (paths: readonly string[]) => void;
  /** A row has gone: the messages of the rows after it move up. */
  removed: (list: string, index: number) => void;
  /** A row has moved: its messages follow it. */
  moved: (list: string, from: number, to: number) => void;
  /** A save has left a list that cannot be sent any more. */
  stale: (list: RowsList) => void;
  warn?: (message: string) => void;
}

/** The rows sent of each list, outer lists first: their index in the form and what was sent. */
export type SentRows = Map<RowsList, { index: number; row: Row; data: FmcRowData }[]>;

let nextKey = 0;

export class RowsList {
  readonly array = new FormArray<FormGroup>([]);
  readonly rows = signal<readonly Row[]>([]);
  /** For the live region: the last row added or removed. */
  readonly announcement = signal('');
  /** Of the list and of its rows. */
  readonly wiring = new Subscription();
  /** Switched off by `enableWhen`: the rows stay, they are not sent. */
  off = false;
  /** Saved, but the new rows have no known `id`: sending them again would create them twice. */
  readonly stale = signal(false);

  constructor(
    readonly field: FmcFormField,
    /** The row that holds this list; `null` for a list of the form. */
    readonly owner: Row | null,
  ) {}

  get config(): FmcRowsConfig {
    return this.field.rows!.config;
  }

  /** `visits.jobs`: the name a template of the page gives. */
  get key(): string {
    return this.owner ? `${this.owner.list.key}.${this.field.name}` : this.field.name;
  }

  /** `contacts`, `visits[1].jobs`: where its messages are now. */
  path(): string {
    return this.owner ? `${rowPath(this.owner)}.${this.field.name}` : this.field.name;
  }
}

export function rowPath(row: Row): string {
  return `${row.list.path()}[${row.list.rows().indexOf(row)}]`;
}

/** The values of a row as `include` and `canRemove` read them. */
export function rowValue(row: Row): Rec {
  const values = row.group.getRawValue() as Rec;
  return row.id == null ? values : { ...values, id: row.id };
}

/** A control holds what an empty one never does: a text that is not a value, a value refused. */
const refused = ({ group, lists }: Scope): boolean =>
  Object.entries(group.controls).some(([name, control]) => {
    const list = lists.get(name);
    return list
      ? list.rows().some(refused)
      : Object.keys(control.errors ?? {}).some((key) => key !== 'required');
  });

// `include` drops only rows still to be created: the server deletes a saved row that is not sent
const counts = (row: Row): boolean =>
  row.saved || (row.list.config.include?.(rowValue(row)) ?? true) || refused(row);

/** After a stored save the rows sent are on the server, with or without an `id`. */
export function markSaved(sent: SentRows): void {
  for (const rows of sent.values()) {
    for (const { row } of rows) row.saved = true;
  }
}

/**
 * A control of what is going to be sent is not valid. Not `form.invalid`: the rows that are not
 * sent keep their validators (Angular puts its own on a field with `required` or `maxlength`).
 */
export function invalidScope({ group, lists }: Scope): boolean {
  return Object.entries(group.controls).some(([name, control]) => {
    const list = lists.get(name);
    return list
      ? list.rows().some((row) => row.included && invalidScope(row))
      : control.status === 'INVALID';
  });
}

/** `markAllAsTouched` of what is going to be sent, so a row left empty shows no error. */
export function touchScope({ group, lists }: Scope): void {
  for (const [name, control] of Object.entries(group.controls)) {
    const list = lists.get(name);
    if (!list) control.markAsTouched();
    else for (const row of list.rows()) if (row.included) touchScope(row);
  }
}

/** The controls of the fields, with their validators and `enableWhen` rules. */
export function buildScope(
  fields: FmcFormField[],
  cells: Cells,
  owner: Row | null,
  /** The values come from a saved record, not from `prefill` or a new row. */
  saved: boolean,
  hooks: RowsHooks,
  wiring: Subscription,
): Scope {
  const controls: Record<string, AbstractControl> = {};
  const lists = new Map<string, RowsList>();
  for (const field of fields) {
    if (field.kind === 'rows') {
      const list = buildList(field, owner, saved, hooks, wiring);
      lists.set(field.name, list);
      controls[field.name] = list.array;
      continue;
    }
    controls[field.name] = new FormControl<unknown>(
      { value: field.initial, disabled: field.locked },
      { validators: fmcValidators(field) },
    );
  }
  const scope: Scope = { fields, group: new FormGroup(controls), lists, rules: () => undefined };
  wireRules(scope, cells, owner, wiring);
  return scope;
}

/** The row is in a list that is off or stale: nothing inside it comes on again. */
const held = (row: Row | null): boolean =>
  !!row && (row.list.off || row.list.stale() || held(row.list.owner));

/**
 * Un campo con `enableWhen` si attiva con l'altro e, spento, si disabilita e si svuota: niente
 * «spuntato ma nascosto». Il valore svuotato parte nel corpo (un booleano torna `false`).
 * A list of rows is only disabled: emptying it would delete the saved rows.
 */
function wireRules(scope: Scope, cells: Cells, owner: Row | null, wiring: Subscription): void {
  const { fields, group, lists } = scope;
  const byName = new Map(fields.map((f) => [f.name, f]));
  const gates = new Set<string>();
  for (const [name, cell] of Object.entries(cells)) {
    if (!cell.enableWhen || !byName.has(name)) continue;
    gates.add(typeof cell.enableWhen === 'string' ? cell.enableWhen : cell.enableWhen.field);
  }
  if (!gates.size) return;
  const apply = (emit: boolean) => {
    // Disabling a list emits the values of its rows: their rules must not enable them again
    if (held(owner)) return;
    for (const [name, on] of Object.entries(fmcEnabledFields(cells, group.getRawValue()))) {
      const field = byName.get(name);
      const control = group.get(name);
      if (!field || !control || field.locked) continue;
      const list = lists.get(name);
      if (list) switchList(list, !on, emit);
      else if (on && control.disabled) control.enable({ emitEvent: emit });
      else if (!on && control.enabled) {
        control.setValue(fmcEmptyValue(field.kind), { emitEvent: emit });
        control.disable({ emitEvent: emit });
      }
    }
  };
  scope.rules = () => apply(false);
  apply(false);
  for (const gate of gates) {
    const control = group.get(gate);
    if (control) wiring.add(control.valueChanges.subscribe(() => apply(true)));
  }
}

function switchList(list: RowsList, off: boolean, emitEvent: boolean): void {
  if (list.off === off) return;
  list.off = off;
  if (off) list.array.disable({ emitEvent });
  else if (!list.stale()) {
    list.array.enable({ emitEvent });
    restoreRows(list);
  }
}

/** `enable()` of a list enables everything inside it: what was off in its rows goes off again. */
function restoreRows(list: RowsList): void {
  for (const row of list.rows()) {
    row.rules();
    for (const inner of row.lists.values()) {
      if (inner.off || inner.stale()) inner.array.disable({ emitEvent: false });
      else restoreRows(inner);
    }
  }
}

function buildList(
  field: FmcFormField,
  owner: Row | null,
  saved: boolean,
  hooks: RowsHooks,
  wiring: Subscription,
): RowsList {
  const list = new RowsList(field, owner);
  wiring.add(list.wiring);
  for (const data of field.initial as unknown[]) {
    append(list, buildRow(list, (data ?? {}) as Rec, saved, hooks));
  }
  // Its rows are shown, never changed nor sent (it disables the lists inside them too)
  if (field.locked) list.array.disable({ emitEvent: false });
  list.wiring.add(list.array.valueChanges.subscribe(() => refresh(list, hooks)));
  return list;
}

function append(list: RowsList, row: Row, emitEvent = true): void {
  list.wiring.add(row.wiring);
  list.rows.update((rows) => [...rows, row]);
  list.array.push(row.group, { emitEvent });
}

function buildRow(list: RowsList, data: Rec, saved: boolean, hooks: RowsHooks): Row {
  const { id: _id, ...children } = list.field.rows!.children as FmcFieldActions;
  const cells = list.config.cells ?? {};
  const id = saved ? ((data['id'] as FmcId | undefined) ?? null) : null;
  const fields = fmcBuildFields({
    metadata: { actions: { POST: children } },
    editing: id !== null,
    record: saved ? data : null,
    prefill: data,
    cells: { ...cells },
    warn: hooks.warn,
  });
  const row = {
    key: ++nextKey,
    id,
    list,
    cells,
    saved,
    included: true,
    last: {},
    wiring: new Subscription(),
  } as Row;
  Object.assign(row, buildScope(fields, cells, row, saved, hooks, row.wiring));
  row.last = row.group.getRawValue() as Rec;
  row.included = counts(row);
  return row;
}

/** After a change in a list: which messages of the server are old, which rows count now. */
function refresh(list: RowsList, hooks: RowsHooks): void {
  const path = list.path();
  const stale: string[] = [];
  list.rows().forEach((row, index) => {
    const now = row.group.getRawValue() as Rec;
    const before = row.last;
    row.last = now;
    const changed = Object.keys(now).filter((name) => !fmcSameValue(before[name], now[name]));
    if (changed.length) {
      stale.push(...changed.map((name) => `${path}[${index}].${name}`));
      stale.push(`${path}[${index}]`, path);
    }
    row.included = counts(row);
  });
  if (stale.length) hooks.changed(stale);
}

export function canAdd(list: RowsList): boolean {
  if (list.array.disabled) return false;
  const rows = list.rows();
  const { max } = list.field.rows!;
  if (max !== null && rows.length >= max) return false;
  const rule = list.config.canAdd ?? true;
  return typeof rule === 'function' ? rule(rows.map(rowValue)) : rule;
}

export function canRemove(list: RowsList, index: number): boolean {
  if (list.array.disabled) return false;
  const rows = list.rows();
  const { min } = list.field.rows!;
  if (!rows[index] || (min !== null && rows.length <= min)) return false;
  const rule = list.config.canRemove ?? true;
  return typeof rule === 'function' ? rule(rowValue(rows[index]), index) : rule;
}

export function addRow(list: RowsList, hooks: RowsHooks, values?: Readonly<Rec>): void {
  // The initial values of the metadata, then those of the page, then those of this call
  const initials = Object.entries(list.field.rows!.children)
    .filter(([, meta]) => meta.initial !== undefined)
    .map(([name, meta]) => [name, meta.initial]);
  const data = { ...Object.fromEntries(initials), ...list.config.create?.(), ...values };
  const row = buildRow(list, data, false, hooks);
  // Before the push: the form reads «modified» when the value changes
  list.array.markAsDirty();
  append(list, row);
  hooks.changed([list.path()]);
}

export function removeRow(list: RowsList, index: number, hooks: RowsHooks): void {
  const row = list.rows()[index];
  if (!row) return;
  const path = list.path();
  hooks.removed(path, index);
  row.wiring.unsubscribe();
  list.array.markAsDirty();
  list.rows.update((rows) => rows.filter((r) => r !== row));
  list.array.removeAt(index);
  hooks.changed([path]);
}

export function canMove(list: RowsList, from: number, to: number): boolean {
  const rows = list.rows();
  return !list.array.disabled && from !== to && !!rows[from] && !!rows[to];
}

export function moveRow(list: RowsList, from: number, to: number, hooks: RowsHooks): void {
  const path = list.path();
  hooks.moved(path, from, to);
  const rows = [...list.rows()];
  const [row] = rows.splice(from, 1);
  rows.splice(to, 0, row);
  list.array.markAsDirty();
  // Before the array emits: the indexes of the rows are read from the signal
  list.rows.set(rows);
  list.array.removeAt(from, { emitEvent: false });
  list.array.insert(to, row.group);
  hooks.changed([path]);
}

/**
 * The values to send: each list as the rows that count, in order. A list without a value is not
 * sent and the server keeps its rows; on create a switched off list is empty, DRF may require it.
 */
export function scopeValues(scope: Scope, sent: SentRows, creating: boolean): Rec {
  const values = scope.group.getRawValue() as Rec;
  for (const [name, list] of scope.lists) {
    if (list.field.locked || list.stale() || (list.off && !creating)) {
      delete values[name];
    } else if (list.off) {
      values[name] = [];
    } else {
      const taken: NonNullable<ReturnType<SentRows['get']>> = [];
      // Set before the rows: outer lists first
      sent.set(list, taken);
      list.rows().forEach((row, index) => {
        if (!row.included) return;
        const inner = scopeValues(row, sent, creating);
        taken.push({ index, row, data: { fields: row.fields, values: inner, id: row.id } });
      });
      values[name] = taken.map((t) => t.data);
    }
  }
  return values;
}

/**
 * After a stored save the rows sent take the `id` of their row in the answer: a saved one by `id`,
 * a new one by the values sent. When that is not certain the list is rebuilt from the answer; an
 * answer that cannot rebuild it, or has fewer rows than were sent, leaves the rows shown and no
 * longer sent. Never an `id` by position.
 */
export function adoptIds(list: RowsList, answer: unknown, sent: SentRows, hooks: RowsHooks): void {
  const rows = sent.get(list);
  if (!rows) return;
  // The rows the server has now: what a `FormData` compares an emptied list with
  list.field.initial = rows.map((r) => r.data.values);
  const fewer = Array.isArray(answer) && answer.length < rows.length;
  // Rows with no `id`, neither in the metadata nor in the record, have no identity to take
  if (!fewer && !('id' in list.field.rows!.children) && rows.every(({ row }) => row.id == null)) {
    return;
  }
  const found = Array.isArray(answer)
    ? matchRows(rows, answer)
    : rows.every(({ row }) => row.id != null)
      ? rows.map((): Rec => ({}))
      : null;
  if (found) {
    rows.forEach(({ row, data }, i) => {
      const item = found[i];
      row.id = (item['id'] as FmcId | undefined) ?? row.id;
      storedSecrets(row, item, data.values);
      for (const inner of row.lists.values()) {
        adoptIds(inner, item[inner.field.name], sent, hooks);
      }
    });
    return;
  }
  const whole =
    Array.isArray(answer) &&
    !lacksRows(
      rows.map((r) => r.data),
      answer,
    );
  const fresh = whole ? rowsFrom(list, answer, hooks) : null;
  if (fresh) {
    for (const row of list.rows()) row.wiring.unsubscribe();
    list.rows.set([]);
    list.array.clear({ emitEvent: false });
    for (const row of fresh) append(list, row, false);
    list.field.initial = answer;
  } else {
    list.stale.set(true);
    list.array.disable({ emitEvent: false });
    hooks.stale(list);
  }
}

const isRec = (value: unknown): value is Rec =>
  !!value && typeof value === 'object' && !Array.isArray(value);

/** Fewer rows in the answer than were sent, here or inside the rows: none may vanish. */
function lacksRows(sent: readonly FmcRowData[], answer: readonly unknown[]): boolean {
  if (answer.length < sent.length) return true;
  const names = new Set(sent.flatMap((row) => row.fields.filter((f) => f.rows).map((f) => f.name)));
  return [...names].some((name) =>
    lacksRows(
      sent.flatMap((row) => (row.values[name] ?? []) as FmcRowData[]),
      answer.flatMap((item): unknown[] => {
        const inner = isRec(item) ? item[name] : null;
        return Array.isArray(inner) ? inner : [];
      }),
    ),
  );
}

/** A field the answer gives back as it was written: not a file, a secret or a list. */
const readable = (field: FmcFormField): boolean =>
  !field.locked && !['file', 'password', 'rows'].includes(field.kind) && field.secretSet === null;

/** The value of a field in an item of the answer (`team_id` also as `team`), else `undefined`. */
function readBack(item: Rec, name: string): unknown {
  if (name in item) return item[name];
  return name.endsWith('_id') ? item[name.slice(0, -3)] : undefined;
}

/** What was sent and what the server writes back: `10` and `"10.00"`, `10:30` and `10:30:00`. */
function sameAnswer(sent: unknown, got: unknown): boolean {
  if (sent == null || sent === '') return got == null || got === '';
  if (got == null) return false;
  if (Array.isArray(sent)) {
    return (
      Array.isArray(got) &&
      got.length === sent.length &&
      sent.every((value) => got.some((other) => sameAnswer(value, other)))
    );
  }
  if (isRec(got)) {
    if (!isRec(sent)) return sameAnswer(sent, got['id']);
    const keys = Object.keys(sent);
    return (
      keys.length === Object.keys(got).length && keys.every((k) => sameAnswer(sent[k], got[k]))
    );
  }
  if (typeof sent === 'number' || typeof got === 'number') return Number(sent) === Number(got);
  const written = String(sent).trim();
  const read = String(got);
  return read === written || (/^\d{2}:\d{2}$/.test(written) && read === `${written}:00`);
}

/** Whether an item of the answer can be the row that was sent. */
function wrote(data: FmcRowData, item: Rec): boolean {
  const fields = data.fields.filter(readable);
  // Without files and lists the body is a plain object
  const body = fmcBuildBody(fields, data.values).body as Rec;
  return fields.every(({ name, meta }) => {
    const got = readBack(item, name);
    if (!(name in body) || got === undefined) return true;
    return meta.type === 'datetime' && typeof got === 'string'
      ? sameAnswer(fmcIsoToLocal(String(body[name])), fmcIsoToLocal(got))
      : sameAnswer(body[name], got);
  });
}

/** The item of the answer of each row sent, in their order; `null` when that is not certain. */
function matchRows(
  rows: NonNullable<ReturnType<SentRows['get']>>,
  answer: unknown[],
): Rec[] | null {
  const items = answer.filter(isRec);
  if (items.length !== rows.length || answer.length !== rows.length) return null;
  const found = rows.map(({ row }) =>
    row.id == null ? undefined : items.find((item) => String(item['id']) === String(row.id)),
  );
  if (rows.some(({ row }, i) => row.id != null && !found[i])) return null;
  const free = items.filter((item) => !found.includes(item));
  for (const [i, { row, data }] of rows.entries()) {
    if (row.id != null) continue;
    const likely = free.filter((item) => wrote(data, item));
    if (likely.length !== 1 || likely[0]['id'] == null || found.includes(likely[0])) return null;
    found[i] = likely[0];
  }
  return found as Rec[];
}

/** Rows made of the answer; `null` when it lacks an `id` or a value that would be saved blank. */
function rowsFrom(list: RowsList, answer: unknown[], hooks: RowsHooks): Row[] | null {
  if (!answer.every((item) => isRec(item) && item['id'] != null)) return null;
  const items = answer as Rec[];
  const rows = items.map((item) => buildRow(list, item, true, hooks));
  const whole = rows.every((row, i) =>
    row.fields.filter(readable).every(({ name }) => readBack(items[i], name) !== undefined),
  );
  if (whole) return rows;
  for (const row of rows) row.wiring.unsubscribe();
  return null;
}

/** A stored row does not ask its secrets again, as `refreshSecrets` does for the form. */
function storedSecrets(row: Row, item: Rec, sent: Readonly<Rec>): void {
  row.fields = row.fields.map((field) => {
    const secret = field.secretSet !== null;
    if (!secret && field.kind !== 'password') return field;
    const flag = item[`${field.name}_set`];
    const wasSent = sent[field.name] !== '' && sent[field.name] != null;
    const secretSet = typeof flag === 'boolean' ? flag : secret ? wasSent || field.secretSet : null;
    // A saved password with no `_set`: unknown, and an empty one is never sent
    const required =
      field.required && secretSet !== true && !(secretSet === null && field.kind === 'password');
    if (field.required && !required) {
      row.group.get(field.name)?.removeValidators(Validators.required);
    }
    return { ...field, secretSet, required };
  });
}

/** Passwords and secrets typed in the rows do not stay in the controls after a save. */
export function forgetRowSecrets(list: RowsList): void {
  for (const row of list.rows()) {
    for (const field of row.fields) {
      if (field.kind === 'password' || field.secretSet !== null)
        row.group.get(field.name)?.reset('');
    }
    for (const inner of row.lists.values()) forgetRowSecrets(inner);
  }
}

/** What the rows show, as `FmcServerErrors` wants it: patterns of the fields and their labels. */
export function errorShape(fields: readonly FmcFormField[]): {
  fields: string[];
  labels: Record<string, string>;
} {
  const patterns: string[] = [];
  const labels: Record<string, string> = {};
  const walk = (list: string, children: FmcFieldActions, cells: Cells) => {
    for (const [name, meta] of Object.entries(children)) {
      const pattern = `${list}[].${name}`;
      labels[pattern] = meta.label;
      if (name === 'id' || meta.read_only || cells[name]?.hidden) continue;
      if (meta.child?.children) walk(pattern, meta.child.children, cells[name]?.rows?.cells ?? {});
      else if (!meta.children && meta.type !== 'nested object') patterns.push(pattern);
    }
  };
  for (const field of fields) {
    labels[field.name] = field.meta.label;
    if (field.rows && !field.hidden) {
      walk(field.name, field.rows.children, field.rows.config.cells ?? {});
    }
  }
  return { fields: patterns, labels };
}
