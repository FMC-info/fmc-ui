import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  LOCALE_ID,
} from '@angular/core';
import { fmcDatePattern } from '@fmc/ui/form';
import { FMC_LOG_TEXTS } from '@fmc/ui/texts';
import {
  LOG_REDACTED,
  logDateText,
  logDecimalMark,
  logNumberText,
  logRedactedText,
} from './log-values';

/** Una modifica di campo; `label` manca nelle righe vecchie copiate. */
export interface FmcLogChange {
  field: string;
  label?: string;
  old: unknown;
  new: unknown;
  /** Foreign keys only (fmc-django 0.9.0): the name of the linked record; `null` for an empty side. */
  old_display?: string | null;
  new_display?: string | null;
}

/** Why a request was refused (L32): validation, constraint, blocked deletion, refusal. */
export interface FmcLogReason {
  field?: string;
  label?: string;
  code?: string;
  message?: string;
  /** Linked records that block a deletion; with the code `more`, the reasons left out. */
  count?: number;
}

/** Forma di `Log.detail` scritta da `log_event` di fmc-django. */
export interface FmcLogDetailData {
  action?: string;
  info?: string;
  changes?: FmcLogChange[] | null;
  data?: Record<string, unknown> | null;
  /** Names of the records the foreign keys of `data` point to (fmc-django 0.9.0). */
  data_display?: Record<string, string> | null;
  /** Readable names of the keys of `data` (fmc-django 0.8.0); `a.b` for a key nested in `a` (0.9.0). */
  data_labels?: Record<string, string> | null;
  reasons?: FmcLogReason[] | null;
}

/** Colore del badge di DaisyUI per la gravità del log (L05); `C` solo nelle righe vecchie copiate. */
export const FMC_LOG_SEVERITY: Readonly<Record<string, 'info' | 'warning' | 'error' | 'neutral'>> =
  {
    I: 'info',
    W: 'warning',
    E: 'error',
    C: 'error',
    S: 'neutral',
    F: 'neutral',
  };

// Classi scritte per intero: Tailwind genera solo quelle che trova nei sorgenti
const BADGE = {
  info: 'badge-info',
  warning: 'badge-warning',
  error: 'badge-error',
  neutral: 'badge-neutral',
} as const;

/** The DaisyUI class of the badge of a severity; not part of the public API. */
export function logBadgeClass(severity: string): string {
  return BADGE[FMC_LOG_SEVERITY[severity] ?? 'info'];
}

// L31: the fields the model fills by itself. The API of 0.8.0 removes them; older rows still have them
const AUTOMATIC_FIELD = /^(created|updated)_(at|by|by_id|by_name)$/;

function shownChanges(detail: FmcLogDetailData): FmcLogChange[] {
  return (detail.changes ?? []).filter((change) => !AUTOMATIC_FIELD.test(change.field));
}

function shownData(detail: FmcLogDetailData): [string, unknown][] {
  return Object.entries(detail.data ?? {}).filter(([key]) => !AUTOMATIC_FIELD.test(key));
}

// The actions on a record, as fmc-django groups them for its sentences; a Map, not an object
const RECORD_ACTIONS = new Map<string, 'actionCreated' | 'actionUpdated' | 'actionDeleted'>([
  ['create', 'actionCreated'],
  ['update', 'actionUpdated'],
  ['m2m_add', 'actionUpdated'],
  ['m2m_remove', 'actionUpdated'],
  ['m2m_clear', 'actionUpdated'],
  ['delete', 'actionDeleted'],
]);

type Names = Readonly<Record<string, string>>;

/** A value ready to be written: a text, a list or the keys of an object. */
interface Value {
  text?: string;
  /** `#id` of the linked record whose name is `text`. */
  id?: string;
  /** Hidden as a whole: `text` is the one of the token, drawn apart from a real value. */
  hidden?: boolean;
  items?: Value[];
  entries?: { key: string; label: string; value: Value }[];
}

// Own keys only: a key of the data may be «constructor»
function nameIn(names: Names, key: string): string | undefined {
  return Object.hasOwn(names, key) ? names[key] : undefined;
}

/** Il dettaglio ha qualcosa da aprire: serve a chi decide se espandere la riga. */
export function hasFmcLogDetail(detail: FmcLogDetailData | null | undefined): boolean {
  return (
    !!detail &&
    (shownChanges(detail).length > 0 || shownData(detail).length > 0 || !!detail.reasons?.length)
  );
}

let nextId = 0;

/**
 * Dettaglio di una riga del log di audit (fmc-django): frase della riga, azione (creato, modificato,
 * eliminato; mai il testo grezzo di `action` e `info`), motivi di un rifiuto, tabella delle
 * modifiche (prima e dopo) e copia dei dati. Solo presentazione: la pagina della
 * lista è `fmc-logs-page`. I valori arrivano già oscurati dal backend: qui non si oscura niente,
 * il suo testo fisso si scrive con quello di `redacted` dei testi; si tolgono solo i campi
 * automatici (L31), che le righe vecchie hanno ancora.
 * Foreign keys show the name of the linked record with its id, when the backend gives it.
 * Dates and dates with time in ISO are written in the format of the page.
 * Decimals take the mark of the page: numbers with a fraction, and texts of two decimals.
 */
@Component({
  selector: 'fmc-log-detail',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fmc-log-detail">
      @if (shownMessage()) {
        <p class="fmc-log-message">{{ shownMessage() }}</p>
      }
      @if (actionLabel()) {
        <div class="fmc-log-head">
          <span class="badge badge-soft fmc-log-action" [class]="badgeClass()">{{
            actionLabel()
          }}</span>
        </div>
      }

      @if (reasons().length) {
        <div class="fmc-log-section" role="group" [attr.aria-labelledby]="uid + '-reasons'">
          <p class="fmc-log-title" [id]="uid + '-reasons'">{{ texts.reasons }}</p>
          <ul class="fmc-log-reasons">
            @for (r of reasons(); track $index) {
              <li class="fmc-log-reason">
                @if (r.name) {
                  <span class="fmc-log-reason-field">{{ r.name }}</span>
                }
                @if (r.message) {
                  <span class="fmc-log-reason-message">{{ r.message }}</span>
                }
                @if (r.count) {
                  <span class="fmc-log-reason-count">{{ r.count }}</span>
                }
                @if (r.meaning) {
                  <span class="fmc-log-reason-code">{{ r.meaning }}</span>
                } @else if (r.code) {
                  <code class="fmc-log-reason-code">{{ r.code }}</code>
                }
              </li>
            }
          </ul>
        </div>
      }

      @if (changes().length) {
        <table class="fmc-log-changes" [attr.aria-label]="changesLabel()">
          <thead>
            <tr>
              <th scope="col">{{ fieldLabel() }}</th>
              <th scope="col">{{ oldLabel() }}</th>
              <th scope="col">{{ newLabel() }}</th>
            </tr>
          </thead>
          <tbody>
            @for (c of changes(); track $index) {
              <tr>
                <th scope="row" class="fmc-log-field">{{ c.label }}</th>
                <td class="fmc-log-old" [attr.data-label]="oldLabel()">
                  <ng-container
                    [ngTemplateOutlet]="written"
                    [ngTemplateOutletContext]="{ $implicit: c.old }"
                  />
                </td>
                <td class="fmc-log-new" [attr.data-label]="newLabel()">
                  <ng-container
                    [ngTemplateOutlet]="written"
                    [ngTemplateOutletContext]="{ $implicit: c.new }"
                  />
                </td>
              </tr>
            }
          </tbody>
        </table>
      }

      @if (dataRows().length) {
        <div class="fmc-log-section" role="group" [attr.aria-labelledby]="uid + '-data'">
          <p class="fmc-log-title" [id]="uid + '-data'">{{ texts.data }}</p>
          <dl class="fmc-log-data">
            @for (r of dataRows(); track r.key) {
              <div class="fmc-log-data-row">
                <dt>{{ r.label }}</dt>
                <dd>
                  <ng-container
                    [ngTemplateOutlet]="written"
                    [ngTemplateOutletContext]="{ $implicit: r.value }"
                  />
                </dd>
              </div>
            }
          </dl>
        </div>
      }
    </div>

    <!-- A value, and what it holds: never raw JSON, never HTML -->
    <ng-template #written let-value>
      @if (value.entries) {
        <dl class="fmc-log-object">
          @for (e of value.entries; track e.key) {
            <div class="fmc-log-object-row">
              <dt>{{ e.label }}</dt>
              <dd>
                <ng-container
                  [ngTemplateOutlet]="written"
                  [ngTemplateOutletContext]="{ $implicit: e.value }"
                />
              </dd>
            </div>
          }
        </dl>
      } @else if (value.items) {
        <ul class="fmc-log-list">
          @for (item of value.items; track $index) {
            <li>
              <ng-container
                [ngTemplateOutlet]="written"
                [ngTemplateOutletContext]="{ $implicit: item }"
              />
            </li>
          }
        </ul>
      } @else if (value.hidden) {
        <span class="fmc-log-redacted"
          ><i class="bi bi-eye-slash" aria-hidden="true"></i><span>{{ value.text }}</span></span
        >
      } @else if (value.id) {
        <span
          >{{ value.text }} <span class="fmc-log-id">({{ value.id }})</span></span
        >
      } @else {
        <span>{{ value.text }}</span>
      }
    </ng-template>
  `,
})
export class FmcLogDetail {
  // G03: default texts from the token; declared before the inputs that read it
  protected readonly texts = inject(FMC_LOG_TEXTS);
  protected readonly uid = `fmc-log-${nextId++}`;
  private readonly locale = inject(LOCALE_ID);
  private readonly datePattern = fmcDatePattern(this.locale);
  private readonly decimalMark = logDecimalMark(this.locale);

  readonly detail = input.required<FmcLogDetailData>();
  /** Gravità della riga (I, W, E, S, F; C nelle righe vecchie): colore dell'azione. */
  readonly severity = input('');
  /** The old name of `severity` (fmc-django 0.7.x); `severity` wins. */
  readonly type = input('');
  /**
   * Il testo della riga (`message` del log di fmc-django 0.4.0 e dopo), in cima come testo.
   * Facoltativo: senza, o vuoto, non compare niente e il resto è come prima.
   */
  readonly message = input<string | null | undefined>(null);
  /** Nome della tabella delle modifiche per i lettori di schermo. */
  readonly changesLabel = input(this.texts.changes);
  readonly fieldLabel = input(this.texts.field);
  readonly oldLabel = input(this.texts.before);
  readonly newLabel = input(this.texts.after);

  protected readonly badgeClass = computed(() => logBadgeClass(this.severity() || this.type()));
  protected readonly actionLabel = computed(() => {
    const key = RECORD_ACTIONS.get(this.detail().action ?? '');
    return key ? this.texts[key] : '';
  });
  protected readonly shownMessage = computed(() => this.redacted(this.message() ?? ''));
  protected readonly changes = computed(() =>
    shownChanges(this.detail()).map((change) => ({
      label: change.label || change.field,
      old: this.linkedValueOf(change.old, change.old_display),
      new: this.linkedValueOf(change.new, change.new_display),
    })),
  );
  protected readonly dataRows = computed(() => {
    const labels = this.detail().data_labels ?? {};
    const names = this.detail().data_display ?? {};
    return shownData(this.detail()).map(([key, value]) => ({
      key,
      label: nameIn(labels, key) || key,
      value: this.linkedValueOf(value, nameIn(names, key), labels, key),
    }));
  });
  protected readonly reasons = computed(() =>
    (this.detail().reasons ?? []).map((reason) => {
      const count = reason.count;
      // `more` closes a list cut short by the backend: its count is not of linked records
      if (reason.code === 'more') {
        return {
          name: '',
          message: '',
          count: this.texts.reasonMore.replace('{count}', String(count ?? '')),
          code: '',
          meaning: '',
        };
      }
      return {
        name: this.redacted(reason.label || reason.field || ''),
        message: this.redacted(reason.message ?? ''),
        count: count === undefined ? '' : this.texts.reasonLinked.replace('{count}', String(count)),
        code: reason.code ?? '',
        meaning: this.meaningOf(reason.code ?? ''),
      };
    }),
  );

  // Own keys only: a code of a project may be «constructor»
  private meaningOf(code: string): string {
    const texts: Readonly<Record<string, string>> = this.texts.reasonCodes;
    return Object.hasOwn(texts, code) ? texts[code] : '';
  }

  private redacted(text: string): string {
    return logRedactedText(text, this.texts.redacted);
  }

  // Without a name (no foreign key, older backend, empty side) the value is written as it is
  private linkedValueOf(
    value: unknown,
    name: string | null | undefined,
    labels: Names = {},
    path = '',
  ): Value {
    if (!name || value === LOG_REDACTED) return this.valueOf(value, labels, path);
    // A record that is gone is already named by its id
    const id = `#${String(value)}`;
    return { text: this.redacted(name), id: name === id ? undefined : id };
  }

  // Vuoto e null diventano un trattino: una cella vuota sembrerebbe un dato mancante per errore.
  // `path` is the dotted key of `data` whose label names the nested keys; empty in the changes
  private valueOf(value: unknown, labels: Names = {}, path = ''): Value {
    if (value === null || value === undefined || value === '') return { text: '—' };
    if (value === LOG_REDACTED) return { text: this.texts.redacted, hidden: true };
    if (typeof value === 'boolean') return { text: value ? this.texts.yes : this.texts.no };
    if (typeof value === 'string') {
      const text = logNumberText(logDateText(value, this.datePattern), this.decimalMark);
      return { text: this.redacted(text) };
    }
    if (typeof value === 'number') return { text: logNumberText(value, this.decimalMark) };
    if (typeof value !== 'object') return { text: String(value) };
    if (Array.isArray(value)) {
      const items = value.map((item) => this.valueOf(item, labels, path));
      // A hidden item stays on its own line, or its look would be lost in the joined text
      if (items.every((item) => item.text !== undefined && !item.hidden)) {
        return { text: items.map((item) => item.text).join(', ') || '—' };
      }
      return { items };
    }
    const entries = Object.entries(value).map(([key, item]) => {
      const nested = path && `${path}.${key}`;
      return {
        key,
        label: (nested && nameIn(labels, nested)) || key,
        value: this.valueOf(item, labels, nested),
      };
    });
    return entries.length ? { entries } : { text: '—' };
  }
}
