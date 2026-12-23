import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  LOCALE_ID,
} from '@angular/core';
import { fmcDatePattern, fmcWriteDate, fmcWriteDateTime, type FmcDatePattern } from '@fmc/ui/form';
import { FMC_RECORD_TEXTS } from '@fmc/ui/texts';

/** Two instants closer than this are the same one. */
const SAME_INSTANT = 1000;

const ISO =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}(?::?\d{2})?)?)?$/;

interface Moment {
  at: number;
  /** As the date fields take it, in the time of the browser. */
  local: string;
}

interface Side {
  name: string | null;
  when: Moment | null;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** A real day, also with its time; a day alone stays that day in any time zone. */
function moment(value: unknown): Moment | null {
  const match = typeof value === 'string' ? ISO.exec(value) : null;
  if (!match) return null;
  const [text, year, month, day, hours, minutes] = match;
  const utc = Date.UTC(Number(year), Number(month) - 1, Number(day));
  // 31 February rolls over into March
  if (new Date(utc).toISOString().slice(0, 10) !== `${year}-${month}-${day}`) return null;
  if (hours === undefined) return { at: utc, local: `${year}-${month}-${day}` };
  if (Number(hours) > 23 || Number(minutes) > 59) return null;
  const date = new Date(text.replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return null;
  return {
    at: date.getTime(),
    local:
      `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
      `T${pad(date.getHours())}:${pad(date.getMinutes())}`,
  };
}

/** Only a text: a number is an id, and an object is not a name. */
const name = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value.trim() : null;

function side(record: Record<string, unknown>, prefix: 'created' | 'updated'): Side {
  return {
    name: name(record[`${prefix}_by_name`]) ?? name(record[`${prefix}_by`]),
    when: moment(record[`${prefix}_at`]),
  };
}

/** The update is worth a line only with another author, or at least a second later. */
function saysNothingNew(updated: Side, created: Side): boolean {
  if (!created.name && !created.when) return false;
  if (updated.name && updated.name !== created.name) return false;
  if (!updated.when) return true;
  return !!created.when && Math.abs(updated.when.at - created.when.at) < SAME_INSTANT;
}

/**
 * Only the fields the stamp reads, out of an answer of the server: who keeps it for the stamp must
 * not keep the rest, which may hold a secret (a temporary password).
 */
export function fmcStampFields(record: unknown): Record<string, unknown> {
  if (!record || typeof record !== 'object') return {};
  return Object.fromEntries(
    Object.entries(record).filter(([key]) => /^(created|updated)_(by|by_name|at)$/.test(key)),
  );
}

/**
 * The keys of `record` that the stamp has taken, shown or found to say the same twice: who lists
 * the record next to the stamp leaves them out.
 */
export function fmcStampKeys(record: object | null | undefined): string[] {
  if (!record) return [];
  const fields = record as Record<string, unknown>;
  return (['created', 'updated'] as const).flatMap((prefix) => {
    const found = side(fields, prefix);
    return [
      ...(found.name ? [`${prefix}_by`, `${prefix}_by_name`] : []),
      ...(found.when ? [`${prefix}_at`] : []),
    ];
  });
}

/**
 * «Created by {name} on {date}» and «Updated by {name} on {date}» in small print (U40), from the
 * automatic fields of a record: `created_at` and `updated_at` in ISO, `created_by` and `updated_by`
 * as text, or `created_by_name` and `updated_by_name`, which win. What is missing or not valid is
 * not written; a number alone as author is an id, and is left out.
 *
 *   <fmc-record-stamp [record]="customer()" />
 *
 * `fmc-meta-form` puts it at the end of an edit and `fmc-crud-page` at the end of a detail.
 */
@Component({
  selector: 'fmc-record-stamp',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.fmc-record-stamp-empty]': '!lines().length' },
  styles: `
    :host {
      display: block;
      min-width: 0;
      margin-top: 1rem;
      color: var(--brand-text-muted);
      font-size: 0.8125rem;
      overflow-wrap: anywhere;
    }
    :host.fmc-record-stamp-empty {
      display: none;
    }
    .fmc-record-stamp-line {
      margin: 0;
    }
  `,
  template: `
    @for (line of lines(); track $index) {
      <p class="fmc-record-stamp-line">{{ line }}</p>
    }
  `,
})
export class FmcRecordStamp {
  /** The record as the API gives it; `null` shows nothing. */
  readonly record = input<object | null>(null);

  private readonly texts = inject(FMC_RECORD_TEXTS);
  private readonly pattern: FmcDatePattern = fmcDatePattern(inject(LOCALE_ID));

  protected readonly lines = computed(() => {
    const record = this.record() as Record<string, unknown> | null;
    if (!record) return [];
    const t = this.texts;
    const created = side(record, 'created');
    const updated = side(record, 'updated');
    const lines = [this.line(created, t.createdByOn, t.createdBy, t.createdOn)];
    if (!saysNothingNew(updated, created)) {
      lines.push(this.line(updated, t.updatedByOn, t.updatedBy, t.updatedOn));
    }
    return lines.filter((line) => line !== null);
  });

  private line({ name, when }: Side, both: string, who: string, date: string): string | null {
    const written = when
      ? when.local.includes('T')
        ? fmcWriteDateTime(when.local, this.pattern)
        : fmcWriteDate(when.local, this.pattern)
      : '';
    const template = name ? (written ? both : who) : written ? date : null;
    // A function, so that a `$` in a name is written as it is
    return (
      template?.replace(/\{(name|date)\}/g, (_, key) => (key === 'name' ? name! : written)) ?? null
    );
  }
}
