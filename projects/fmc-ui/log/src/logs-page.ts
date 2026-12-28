import type { HttpContext, HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  LOCALE_ID,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FmcCrudPage, type FmcCrudConfig } from '@fmc/ui/crud';
import { FmcCrudApi } from '@fmc/ui/http';
import { FMC_TABLE_FORMATS, FmcCell, fmcFormatCell, FmcRowDetail } from '@fmc/ui/table';
import { FMC_LOG_TEXTS } from '@fmc/ui/texts';
import { catchError, map, of, switchMap, tap } from 'rxjs';
import { FmcLogDetail, hasFmcLogDetail, logBadgeClass } from './log-detail';
import {
  logArea,
  logAuthor,
  logColumns,
  logFilters,
  logRecord,
  logSeverity,
  type LogChoices,
} from './logs-logic';
import { logRedactedText } from './log-values';
import type { FmcLogChoices, FmcLogRow, FmcLogsConfig } from './logs-types';

/**
 * The page of the audit log (L24), on `fmc-crud-page`, read only:
 * `<fmc-logs-page [config]="{ path: 'system/logs/' }" />`.
 *
 * The choices of all the filters come from one `GET <path>choices/`, asked before the list: the
 * CRUD page starts its filters again when its configuration changes, so it is given one that has
 * them already. Only staff may read the log: the backend and the routes of the project see to it.
 */
@Component({
  selector: 'fmc-logs-page',
  imports: [FmcCell, FmcCrudPage, FmcLogDetail, FmcRowDetail],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (crudConfig(); as crud) {
      @if (choicesFailed()) {
        <div class="alert alert-warning alert-soft fmc-logs-notice" role="alert">
          <i class="bi bi-exclamation-triangle" aria-hidden="true"></i>
          <span>{{ texts.choicesError }}</span>
        </div>
      }
      <fmc-crud-page [config]="crud" [context]="context()" [initialFilters]="opened()">
        <ng-template fmcCell="severity" let-row>
          <span class="badge badge-sm whitespace-nowrap" [class]="badgeClass(severity(row).code)">{{
            severity(row).label
          }}</span>
        </ng-template>
        <ng-template fmcCell="area" let-row>
          <span class="fmc-logs-area">
            <span>{{ area(row).domain }}</span>&ngsp;<span class="fmc-cell-muted">{{
              area(row).object
            }}</span>
          </span>
        </ng-template>
        <ng-template fmcCell="message" let-row>
          <span class="fmc-logs-message">{{ sentence(row) }}</span>
        </ng-template>
        <ng-template fmcCell="record" let-row>
          <span class="fmc-logs-wrap">{{ record(row) }}</span>
        </ng-template>
        <ng-template fmcCell="author" let-row>
          <span class="fmc-logs-wrap">{{ author(row) }}</span>
        </ng-template>
        <ng-template fmcRowDetail let-row>
          <fmc-log-detail
            [detail]="row.detail"
            [severity]="severity(row).code"
            [message]="row.message"
          />
        </ng-template>
      </fmc-crud-page>
    } @else {
      <div class="fmc-logs-waiting" role="status">
        <span class="loading loading-spinner" aria-hidden="true"></span>
        <span class="sr-only">{{ texts.loading }}</span>
      </div>
    }
  `,
  host: { class: 'fmc-logs' },
})
export class FmcLogsPage {
  readonly config = input.required<FmcLogsConfig>();
  /** U42: what the filters open with, as read from the address (as in `fmc-crud-page`). */
  readonly initialFilters = input<Readonly<Record<string, unknown>> | null | undefined>(null);
  /** Context of every request, for projects that show errors themselves. */
  readonly context = input<HttpContext | null>(null);

  private readonly api = inject(FmcCrudApi);
  protected readonly texts = inject(FMC_LOG_TEXTS);
  private readonly locale = inject(LOCALE_ID);
  private readonly formats = inject(FMC_TABLE_FORMATS);

  private readonly path = computed(() => this.config().path);
  private readonly choices = signal<LogChoices | null>(null);
  protected readonly choicesFailed = computed(() => {
    const choices = this.choices();
    return choices !== null && choices.state !== 'loaded';
  });
  // By content: a new object with the same filters must not start the page again
  protected readonly opened = computed(
    () => this.initialFilters() ?? this.config().initialFilters ?? null,
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );

  protected readonly crudConfig = computed<FmcCrudConfig<FmcLogRow> | null>(() => {
    const choices = this.choices();
    if (!choices) return null;
    const config = this.config();
    const texts = this.texts;
    return {
      title: config.title ?? texts.title,
      subtitle: config.subtitle,
      path: config.path,
      // Only for the windows of a record, which a read only page does not open
      singular: '',
      columns: logColumns(texts, config.columns),
      filters: logFilters(texts, choices, this.opened() ?? {}, config.filters, config.filterGrid),
      collapsibleFilters: config.collapsibleFilters,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      paginated: true,
      pageSize: config.pageSize,
      table: {
        mobile: 'cards',
        expandable: true,
        expandableWhen: (row) => hasFmcLogDetail(row.detail),
        // Many rows have the same code, some in the same minute: the id tells them apart
        rowName: (row) => `${row.code}, ${this.when(row)} (#${row.id})`,
        emptyText: texts.empty,
      },
    };
  });

  protected readonly badgeClass = logBadgeClass;
  protected readonly severity = logSeverity;
  protected readonly area = logArea;

  constructor() {
    toObservable(this.path)
      .pipe(
        tap(() => this.choices.set(null)),
        switchMap((path) =>
          this.api.get<FmcLogChoices>(path, 'choices', this.context() ?? undefined).pipe(
            map((value): LogChoices => ({ state: 'loaded', value })),
            catchError((error: HttpErrorResponse) =>
              of<LogChoices>({ state: error.status === 404 ? 'missing' : 'failed' }),
            ),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((choices) => this.choices.set(choices));
  }

  private when(row: FmcLogRow): string {
    const column = { key: 'created_at', label: '', type: 'datetime' } as const;
    return fmcFormatCell(column, row, { locale: this.locale, formats: this.formats });
  }

  protected sentence(row: FmcLogRow): string {
    return logRedactedText(row.message || row.summary || '', this.texts.redacted);
  }

  protected record(row: FmcLogRow): string {
    return logRedactedText(logRecord(row), this.texts.redacted);
  }

  protected author(row: FmcLogRow): string {
    return logAuthor(row, this.texts);
  }
}
