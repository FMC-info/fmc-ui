import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  LOCALE_ID,
  output,
} from '@angular/core';
import { FMC_FORM_TEXTS } from '@fmc/ui/texts';
import {
  fmcAddDays,
  fmcAddMonths,
  fmcClampDay,
  fmcFirstWeekday,
  fmcMonthTitle,
  fmcMonthWeeks,
  fmcWeekday,
  fmcWeekdayNames,
} from './date-text';
import { fmcTrapTab } from './picker-popup';

/** Rows of every month, so that the panel does not change height under the pointer. */
const ROWS = 6;

interface Day {
  iso: string;
  number: number;
  /** Outside the limits of the field. */
  off: boolean;
}

/**
 * Internal: one month, as the «Date Picker Dialog» of ARIA APG. The date field loads it with
 * `@defer` the first time it opens, so it stays out of the public API.
 *
 * Grid: arrows move by day and week, Home and End to the ends of the week, PageUp and PageDown by
 * month, with Shift by year; Enter and Space choose. The keyboard never leaves the limits.
 */
@Component({
  selector: 'fmc-calendar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'fmc-calendar',
    role: 'dialog',
    'aria-modal': 'true',
    '[attr.aria-label]': 'heading()',
    '(keydown)': 'trap($event)',
  },
  template: `
    <div class="fmc-calendar-head">
      <button
        type="button"
        class="fmc-calendar-nav"
        [attr.aria-label]="texts.previousYear"
        [attr.aria-disabled]="atStart() || null"
        (click)="page(-12)"
      >
        <i class="bi bi-chevron-double-left" aria-hidden="true"></i>
      </button>
      <button
        type="button"
        class="fmc-calendar-nav"
        [attr.aria-label]="texts.previousMonth"
        [attr.aria-disabled]="atStart() || null"
        (click)="page(-1)"
      >
        <i class="bi bi-chevron-left" aria-hidden="true"></i>
      </button>
      <div class="fmc-calendar-title" aria-live="polite" [id]="titleId()">{{ title() }}</div>
      <button
        type="button"
        class="fmc-calendar-nav"
        [attr.aria-label]="texts.nextMonth"
        [attr.aria-disabled]="atEnd() || null"
        (click)="page(1)"
      >
        <i class="bi bi-chevron-right" aria-hidden="true"></i>
      </button>
      <button
        type="button"
        class="fmc-calendar-nav"
        [attr.aria-label]="texts.nextYear"
        [attr.aria-disabled]="atEnd() || null"
        (click)="page(12)"
      >
        <i class="bi bi-chevron-double-right" aria-hidden="true"></i>
      </button>
    </div>
    <table
      class="fmc-calendar-grid"
      role="grid"
      [attr.aria-labelledby]="titleId()"
      (keydown)="move($event)"
      (keyup)="release($event)"
    >
      <thead>
        <tr>
          @for (weekday of weekdays; track weekday.long) {
            <th scope="col" [attr.abbr]="weekday.long">
              <span aria-hidden="true">{{ weekday.short }}</span>
              <span class="fmc-calendar-sr">{{ weekday.long }}</span>
            </th>
          }
        </tr>
      </thead>
      <tbody>
        @for (week of weeks(); track $index) {
          <tr [attr.aria-hidden]="week.empty || null">
            @for (day of week.days; track $index) {
              @if (day) {
                <td
                  [attr.data-date]="day.iso"
                  [attr.tabindex]="day.iso === current() ? 0 : -1"
                  [attr.aria-selected]="day.iso === value() ? true : null"
                  [attr.aria-current]="day.iso === today() ? 'date' : null"
                  [attr.aria-disabled]="day.off || null"
                  (click)="pick(day.iso)"
                >
                  <span class="fmc-calendar-day">{{ day.number }}</span>
                </td>
              } @else {
                <td></td>
              }
            }
          </tr>
        }
      </tbody>
    </table>
    <div class="fmc-calendar-foot">
      <button
        type="button"
        class="fmc-calendar-action fmc-calendar-today"
        [disabled]="todayOff()"
        (click)="pick(today())"
      >
        {{ texts.today }}
      </button>
      <button
        type="button"
        class="fmc-calendar-action fmc-calendar-clear"
        [disabled]="!clearable()"
        (click)="cleared.emit()"
      >
        {{ texts.clearDate }}
      </button>
    </div>
  `,
})
export class FmcCalendar {
  /** Accessible name of the panel. */
  readonly heading = input.required<string>();
  readonly titleId = input.required<string>();
  /** Chosen day, `YYYY-MM-DD`. */
  readonly value = input<string | null>(null);
  readonly today = input.required<string>();
  readonly min = input<string | null>(null);
  readonly max = input<string | null>(null);
  /** There is something to clear. */
  readonly clearable = input(false);
  readonly picked = output<string>();
  readonly cleared = output<void>();

  protected readonly texts = inject(FMC_FORM_TEXTS);
  private readonly locale = inject(LOCALE_ID);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  private readonly firstWeekday = fmcFirstWeekday(this.locale);
  protected readonly weekdays = fmcWeekdayNames(this.locale, this.firstWeekday);

  /** The day under the keyboard: its month is the one shown. */
  protected readonly current = linkedSignal(() => this.clamp(this.value() ?? this.today()));
  protected readonly title = computed(() => fmcMonthTitle(this.locale, this.current()));
  protected readonly weeks = computed(() => {
    const [year, month] = this.current().split('-').map(Number);
    const rows: (string | null)[][] = fmcMonthWeeks(year, month, this.firstWeekday);
    while (rows.length < ROWS) rows.push(Array<null>(7).fill(null));
    return rows.map((row) => ({
      empty: row.every((iso) => !iso),
      days: row.map((iso): Day | null =>
        iso ? { iso, number: Number(iso.slice(8)), off: this.clamp(iso) !== iso } : null,
      ),
    }));
  });
  protected readonly atStart = computed(() => {
    const min = this.min();
    return !!min && this.current().slice(0, 7) <= min.slice(0, 7);
  });
  protected readonly atEnd = computed(() => {
    const max = this.max();
    return !!max && this.current().slice(0, 7) >= max.slice(0, 7);
  });
  protected readonly todayOff = computed(() => this.clamp(this.today()) !== this.today());

  constructor() {
    this.focusDay();
  }

  protected trap(event: KeyboardEvent): void {
    fmcTrapTab(event, this.host);
  }

  protected pick(iso: string): void {
    if (this.clamp(iso) === iso) this.picked.emit(iso);
  }

  // Off with aria-disabled, not disabled: a focused button must not lose the focus
  protected page(months: number): void {
    if (months < 0 ? this.atStart() : this.atEnd()) return;
    this.current.set(this.clamp(fmcAddMonths(this.current(), months)));
  }

  protected move(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const day = this.current();
    const column = (fmcWeekday(day) - this.firstWeekday + 7) % 7;
    const months = event.shiftKey ? 12 : 1;
    let next: string;
    switch (event.key) {
      case 'ArrowLeft':
        next = fmcAddDays(day, -1);
        break;
      case 'ArrowRight':
        next = fmcAddDays(day, 1);
        break;
      case 'ArrowUp':
        next = fmcAddDays(day, -7);
        break;
      case 'ArrowDown':
        next = fmcAddDays(day, 7);
        break;
      case 'Home':
        next = fmcAddDays(day, -column);
        break;
      case 'End':
        next = fmcAddDays(day, 6 - column);
        break;
      case 'PageUp':
        next = fmcAddMonths(day, -months);
        break;
      case 'PageDown':
        next = fmcAddMonths(day, months);
        break;
      case 'Enter':
        // Prevented: it must not send the form around the field
        event.preventDefault();
        if (!event.repeat) this.pick(day);
        return;
      case ' ':
        // Chosen on release, as a button: the focus goes back to a button only after the key
        event.preventDefault();
        return;
      default:
        return;
    }
    event.preventDefault();
    this.current.set(this.clamp(next));
    this.focusDay();
  }

  protected release(event: KeyboardEvent): void {
    if (event.key !== ' ') return;
    event.preventDefault();
    this.pick(this.current());
  }

  private clamp(iso: string): string {
    return fmcClampDay(iso, this.min(), this.max());
  }

  private focusDay(): void {
    // After the panel is placed (a write hook) and the cells are drawn
    afterNextRender(
      {
        read: () =>
          this.host.querySelector<HTMLElement>(`td[data-date="${this.current()}"]`)?.focus(),
      },
      { injector: this.injector },
    );
  }
}
