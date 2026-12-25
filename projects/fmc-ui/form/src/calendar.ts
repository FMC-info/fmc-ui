import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { FmcTip } from '@fmc/ui/tooltip';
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
import { FmcGridPanel } from './grid-panel';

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
 * month, with Shift by year; Enter and Space choose. The keyboard never leaves the limits. What the
 * page writes inside it (the time of the day) goes between the grid and the buttons.
 */
@Component({
  selector: 'fmc-calendar',
  imports: [FmcTip],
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
        [fmcTip]="texts.previousYearTip"
        [attr.aria-disabled]="atStart() || null"
        (click)="page(-12)"
      >
        <i class="bi bi-chevron-double-left" aria-hidden="true"></i>
      </button>
      <button
        type="button"
        class="fmc-calendar-nav"
        [attr.aria-label]="texts.previousMonth"
        [fmcTip]="texts.previousMonthTip"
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
        [fmcTip]="texts.nextMonthTip"
        [attr.aria-disabled]="atEnd() || null"
        (click)="page(1)"
      >
        <i class="bi bi-chevron-right" aria-hidden="true"></i>
      </button>
      <button
        type="button"
        class="fmc-calendar-nav"
        [attr.aria-label]="texts.nextYear"
        [fmcTip]="texts.nextYearTip"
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
    <!-- One block: with the time it stays at the bottom of a panel that scrolls (form.css) -->
    <div class="fmc-calendar-end">
      <ng-content />
      <div class="fmc-calendar-foot">
        <button
          type="button"
          class="fmc-calendar-action fmc-calendar-today"
          [disabled]="todayOff()"
          [fmcTip]="texts.todayTip"
          (click)="pick(today())"
        >
          {{ texts.today }}
        </button>
        <button
          type="button"
          class="fmc-calendar-action fmc-calendar-clear"
          [disabled]="!clearable()"
          [fmcTip]="texts.clearDateTip"
          (click)="cleared.emit()"
        >
          {{ texts.clearDate }}
        </button>
        @if (doneButton()) {
          <button
            type="button"
            class="fmc-calendar-action fmc-calendar-done"
            [fmcTip]="texts.doneTip"
            (click)="done.emit()"
          >
            {{ texts.done }}
          </button>
        }
      </div>
    </div>
  `,
})
export class FmcCalendar extends FmcGridPanel {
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
  /** A day does not close the panel (there is a time too): a button does. */
  readonly doneButton = input(false);
  readonly picked = output<string>();
  readonly cleared = output<void>();
  readonly done = output<void>();

  private readonly firstWeekday = fmcFirstWeekday(this.locale);
  protected readonly weekdays = fmcWeekdayNames(this.locale, this.firstWeekday);
  protected readonly cellAttribute = 'data-date';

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

  protected pick(iso: string): void {
    if (this.clamp(iso) === iso) this.picked.emit(iso);
  }

  // Off with aria-disabled, not disabled: a focused button must not lose the focus
  protected page(months: number): void {
    if (months < 0 ? this.atStart() : this.atEnd()) return;
    this.current.set(this.clamp(fmcAddMonths(this.current(), months)));
  }

  protected target(day: string, event: KeyboardEvent): string | null {
    const column = (fmcWeekday(day) - this.firstWeekday + 7) % 7;
    const months = event.shiftKey ? 12 : 1;
    switch (event.key) {
      case 'ArrowLeft':
        return fmcAddDays(day, -1);
      case 'ArrowRight':
        return fmcAddDays(day, 1);
      case 'ArrowUp':
        return fmcAddDays(day, -7);
      case 'ArrowDown':
        return fmcAddDays(day, 7);
      case 'Home':
        return fmcAddDays(day, -column);
      case 'End':
        return fmcAddDays(day, 6 - column);
      case 'PageUp':
        return fmcAddMonths(day, -months);
      case 'PageDown':
        return fmcAddMonths(day, months);
      default:
        return null;
    }
  }

  protected clamp(iso: string): string {
    return fmcClampDay(iso, this.min(), this.max());
  }
}
