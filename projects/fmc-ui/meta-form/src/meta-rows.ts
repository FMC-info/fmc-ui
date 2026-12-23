// The controls of the metadata form and of its nested rows (U33): no DOM and no HTTP, only forms
// and signals. A row is a small form of its own, built like the form that holds it.
import { signal } from '@angular/core';
import { FormArray, FormControl, FormGroup, type AbstractControl } from '@angular/forms';
import type { FmcId } from '@fmc/ui/http';
import { Subscription } from 'rxjs';
import {
  fmcBuildFields,
  fmcEmptyValue,
  fmcEnabledFields,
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
}

export interface Row extends Scope {
  /** Stable while the form lives: ids and `track`. */
  key: number;
  /** Of a saved row. */
  id: FmcId | null;
  list: RowsList;
  cells: Cells;
  /** `include` says it goes in the body; a row that does not is not validated either. */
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
  warn?: (message: string) => void;
}

let nextKey = 0;

export class RowsList {
  readonly array = new FormArray<FormGroup>([]);
  readonly rows = signal<readonly Row[]>([]);
  /** For the live region: the last row added or removed. */
  readonly announcement = signal('');
  /** Of the list and of its rows. */
  readonly wiring = new Subscription();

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
  const scope: Scope = { fields, group: new FormGroup(controls), lists };
  wireRules(scope, cells, wiring);
  return scope;
}

/**
 * Un campo con `enableWhen` si attiva con l'altro e, spento, si disabilita e si svuota: niente
 * «spuntato ma nascosto». Il valore svuotato parte nel corpo (un booleano torna `false`).
 */
function wireRules({ fields, group, lists }: Scope, cells: Cells, wiring: Subscription): void {
  const byName = new Map(fields.map((f) => [f.name, f]));
  const gates = new Set<string>();
  for (const [name, cell] of Object.entries(cells)) {
    if (!cell.enableWhen || !byName.has(name)) continue;
    gates.add(typeof cell.enableWhen === 'string' ? cell.enableWhen : cell.enableWhen.field);
  }
  if (!gates.size) return;
  const apply = (emit: boolean) => {
    for (const [name, on] of Object.entries(fmcEnabledFields(cells, group.getRawValue()))) {
      const field = byName.get(name);
      const control = group.get(name);
      if (!field || !control || field.locked) continue;
      if (on && control.disabled) control.enable({ emitEvent: emit });
      else if (!on && control.enabled) {
        const list = lists.get(name);
        if (list) clearList(list, emit);
        else control.setValue(fmcEmptyValue(field.kind), { emitEvent: emit });
        control.disable({ emitEvent: emit });
      }
    }
  };
  apply(false);
  for (const gate of gates) {
    const control = group.get(gate);
    if (control) wiring.add(control.valueChanges.subscribe(() => apply(true)));
  }
}

function clearList(list: RowsList, emitEvent: boolean): void {
  for (const row of list.rows()) row.wiring.unsubscribe();
  list.rows.set([]);
  list.array.clear({ emitEvent });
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

function append(list: RowsList, row: Row): void {
  list.wiring.add(row.wiring);
  list.rows.update((rows) => [...rows, row]);
  list.array.push(row.group);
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
    included: true,
    last: {},
    wiring: new Subscription(),
  } as Row;
  Object.assign(row, buildScope(fields, cells, row, saved, hooks, row.wiring));
  row.last = row.group.getRawValue() as Rec;
  row.included = list.config.include?.(rowValue(row)) ?? true;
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
    row.included = list.config.include?.(rowValue(row)) ?? true;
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

export function addRow(list: RowsList, hooks: RowsHooks): void {
  // The initial values of the metadata, then those of the page
  const initials = Object.entries(list.field.rows!.children)
    .filter(([, meta]) => meta.initial !== undefined)
    .map(([name, meta]) => [name, meta.initial]);
  const data = { ...Object.fromEntries(initials), ...list.config.create?.() };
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

/**
 * The values to send: each list as the rows that count, in order. `sent` notes for each list the
 * index in the form of every row sent, outer lists first.
 */
export function scopeValues(scope: Scope, sent: Map<RowsList, number[]>): Rec {
  const values = scope.group.getRawValue() as Rec;
  for (const [name, list] of scope.lists) {
    const rows = list.rows();
    const indexes = rows.flatMap((row, index) => (row.included ? [index] : []));
    sent.set(list, indexes);
    values[name] = indexes.map((index): FmcRowData => {
      const row = rows[index];
      return { fields: row.fields, values: scopeValues(row, sent), id: row.id };
    });
  }
  return values;
}

/**
 * After a save the new rows take the id of the answer, so a second save does not create them again.
 * Only when the answer has the rows sent, with the saved ones where they were.
 */
export function adoptIds(list: RowsList, answer: unknown, sent: Map<RowsList, number[]>): void {
  const indexes = sent.get(list) ?? [];
  if (!Array.isArray(answer) || answer.length !== indexes.length) return;
  const items = answer as (Rec | null)[];
  const rows = indexes.map((index) => list.rows()[index]);
  if (rows.some((row, i) => row?.id != null && items[i]?.['id'] !== row.id)) return;
  rows.forEach((row, i) => {
    const item = items[i];
    if (!row || !item) return;
    row.id = (item['id'] as FmcId | undefined) ?? row.id;
    for (const inner of row.lists.values()) adoptIds(inner, item[inner.field.name], sent);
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
