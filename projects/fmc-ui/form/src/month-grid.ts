import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { fmcYearAllowed, fmcYearBounds, type FmcYearLimits } from '@fmc/ui/period-memory';
import { FmcTip } from '@fmc/ui/tooltip';
import { monthNames } from './date-parts';
import { fmcAddMonths, fmcClampDay } from './date-text';
import { FmcGridPanel } from './grid-panel';

const COLUMNS = 3;

/**
 * Internal: the twelve months of a year (U35), in the date field and in the period picker, loaded
 * with `@defer` like the calendar. A month is «YYYY-MM».
 *
 * Grid: arrows move by month and row, Home and End to the ends of the row, PageUp and PageDown by
 * year; Enter and Space choose. A month kept by the field outside its range (a value saved long
 * ago) can still be reached and taken, and only that one.
 */
@Component({
  selector: 'fmc-month-grid',
  imports: [FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'fmc-calendar fmc-months',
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
        <i class="bi bi-chevron-left" aria-hidden="true"></i>
      </button>
      <div class="fmc-calendar-title" aria-live="polite" [id]="titleId()">{{ year() }}</div>
      <button
        type="button"
        class="fmc-calendar-nav"
        [attr.aria-label]="texts.nextYear"
        [fmcTip]="texts.nextYearTip"
        [attr.aria-disabled]="atEnd() || null"
        (click)="page(12)"
      >
        <i class="bi bi-chevron-right" aria-hidden="true"></i>
      </button>
    </div>
    <table
      class="fmc-calendar-grid fmc-months-grid"
      role="grid"
      [attr.aria-labelledby]="titleId()"
      (keydown)="move($event)"
      (keyup)="release($event)"
    >
      <tbody>
        @for (row of rows(); track $index) {
          <tr>
            @for (month of row; track $index) {
              <td
                [attr.data-month]="month.iso"
                [attr.tabindex]="month.iso === current() ? 0 : -1"
                [attr.aria-selected]="month.iso === value() ? true : null"
                [attr.aria-current]="month.iso === today() ? 'date' : null"
                [attr.aria-disabled]="month.off || null"
                (click)="pick(month.iso)"
              >
                <span class="fmc-calendar-day">
                  <span aria-hidden="true">{{ month.short }}</span>
                  <span class="fmc-calendar-sr">{{ month.long }}</span>
                </span>
              </td>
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
        [fmcTip]="todayTip() ?? texts.thisMonthTip"
        (click)="pick(today())"
      >
        {{ texts.thisMonth }}
      </button>
      @if (!hideClear()) {
        <button
          type="button"
          class="fmc-calendar-action fmc-calendar-clear"
          [disabled]="!clearable()"
          [fmcTip]="texts.clearDateTip"
          (click)="cleared.emit()"
        >
          {{ texts.clearDate }}
        </button>
      }
    </div>
  `,
})
export class FmcMonthGrid extends FmcGridPanel {
  /** Accessible name of the panel. */
  readonly heading = input.required<string>();
  readonly titleId = input.required<string>();
  readonly value = input<string | null>(null);
  readonly today = input.required<string>();
  /** First and last month of the range; without, those of `years`. */
  readonly min = input<string | null>(null);
  readonly max = input<string | null>(null);
  /** Years that can be chosen, on top of `min` and `max`. */
  readonly years = input<FmcYearLimits | null>(null);
  /** The month the form holds, also outside the range. */
  readonly kept = input<string | null>(null);
  readonly clearable = input(false);
  /** No «Clear» button: for a month that cannot be empty. */
  readonly hideClear = input(false, { transform: booleanAttribute });
  /** Suggestion of «This month» where there is no field to fill. */
  readonly todayTip = input<string | null>(null);
  readonly picked = output<string>();
  readonly cleared = output<void>();

  private readonly names = monthNames(this.locale);
  private readonly shortNames = monthNames(this.locale, 'short');
  protected readonly cellAttribute = 'data-month';

  private readonly from = computed(() => this.min() ?? `${fmcYearBounds(this.years()).min}-01`);
  private readonly to = computed(() => this.max() ?? `${fmcYearBounds(this.years()).max}-12`);
  // How far the arrows go: the range, stretched to the month kept
  private readonly first = computed(() => {
    const kept = this.kept();
    return kept && kept < this.from() ? kept : this.from();
  });
  private readonly last = computed(() => {
    const kept = this.kept();
    return kept && kept > this.to() ? kept : this.to();
  });

  protected readonly current = linkedSignal(() => this.clamp(this.value() ?? this.today()));
  protected readonly year = computed(() => this.current().slice(0, 4));
  protected readonly rows = computed(() => {
    const year = this.year();
    const months = this.names.map((long, index) => {
      const iso = `${year}-${String(index + 1).padStart(2, '0')}`;
      return { iso, long, short: this.shortNames[index], off: this.isOff(iso) };
    });
    return [0, 1, 2, 3].map((row) => months.slice(row * COLUMNS, (row + 1) * COLUMNS));
  });
  protected readonly atStart = computed(() => this.year() <= this.first().slice(0, 4));
  protected readonly atEnd = computed(() => this.year() >= this.last().slice(0, 4));
  protected readonly todayOff = computed(() => this.isOff(this.today()));

  protected pick(month: string): void {
    if (!this.isOff(month)) this.picked.emit(month);
  }

  protected page(months: number): void {
    if (months < 0 ? this.atStart() : this.atEnd()) return;
    this.current.set(this.clamp(this.add(this.current(), months)));
  }

  protected target(month: string, event: KeyboardEvent): string | null {
    const column = (Number(month.slice(5)) - 1) % COLUMNS;
    const steps: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -COLUMNS,
      ArrowDown: COLUMNS,
      Home: -column,
      End: COLUMNS - 1 - column,
      PageUp: -12,
      PageDown: 12,
    };
    return event.key in steps ? this.add(month, steps[event.key]) : null;
  }

  protected clamp(month: string): string {
    return fmcClampDay(month, this.first(), this.last());
  }

  private add(month: string, months: number): string {
    return fmcAddMonths(`${month}-01`, months).slice(0, 7);
  }

  private isOff(month: string): boolean {
    if (month === this.kept()) return false;
    const year = Number(month.slice(0, 4));
    return month < this.from() || month > this.to() || !fmcYearAllowed(this.years(), year);
  }
}
