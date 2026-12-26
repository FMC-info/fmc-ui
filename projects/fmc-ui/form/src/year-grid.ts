import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { fmcYearAllowed, fmcYearBounds, type FmcYearLimits } from '@fmc/ui/period-memory';
import { FMC_PERIOD_TEXTS } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import { FmcGridPanel } from './grid-panel';

const COLUMNS = 3;
const PAGE = 12;
/** Without a last year, the first page ends this many years after the current one. */
const AHEAD = 2;

/**
 * Internal: twelve years at a time, a panel like the one of the months. Pages are counted back from the
 * last year of the limits, so a short range stands on one page.
 *
 * Grid: arrows move by year and row, Home and End to the ends of the row, PageUp and PageDown by
 * page; Enter and Space choose. A chosen year outside the limits can still be reached and taken.
 */
@Component({
  selector: 'fmc-year-grid',
  imports: [FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'fmc-calendar fmc-months fmc-years',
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
        [attr.aria-label]="periodTexts.previousYears"
        [fmcTip]="periodTexts.previousYearsTip"
        [attr.aria-disabled]="atStart() || null"
        (click)="page(-1)"
      >
        <i class="bi bi-chevron-left" aria-hidden="true"></i>
      </button>
      <div class="fmc-calendar-title" aria-live="polite" [id]="titleId()">{{ title() }}</div>
      <button
        type="button"
        class="fmc-calendar-nav"
        [attr.aria-label]="periodTexts.nextYears"
        [fmcTip]="periodTexts.nextYearsTip"
        [attr.aria-disabled]="atEnd() || null"
        (click)="page(1)"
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
            @for (year of row; track $index) {
              <td
                [attr.data-year]="year.value"
                [attr.tabindex]="year.value === +current() ? 0 : -1"
                [attr.aria-selected]="year.value === value() ? true : null"
                [attr.aria-current]="year.value === today() ? 'date' : null"
                [attr.aria-disabled]="year.off || null"
                (click)="pick(year.value)"
              >
                <span class="fmc-calendar-day">{{ year.value }}</span>
              </td>
            }
          </tr>
        }
      </tbody>
    </table>
  `,
})
export class FmcYearGrid extends FmcGridPanel {
  protected readonly periodTexts = inject(FMC_PERIOD_TEXTS);

  /** Accessible name of the panel. */
  readonly heading = input.required<string>();
  readonly titleId = input.required<string>();
  readonly value = input<number | null>(null);
  /** The current year. */
  readonly today = input.required<number>();
  readonly years = input<FmcYearLimits | null>(null);
  readonly picked = output<number>();

  protected readonly cellAttribute = 'data-year';

  // How far the arrows go: the limits, stretched to the chosen year
  private readonly ends = computed(() => {
    const { min, max } = fmcYearBounds(this.years());
    const value = this.value();
    return { first: Math.min(min, value ?? min), last: Math.max(max, value ?? max) };
  });
  private readonly anchor = computed(() => {
    const { max } = fmcYearBounds(this.years());
    return max < 9999 ? max : this.today() + AHEAD;
  });

  protected readonly current = linkedSignal(() => this.clamp(String(this.value() ?? this.today())));
  private readonly pageEnd = computed(
    () => this.anchor() - Math.floor((this.anchor() - Number(this.current())) / PAGE) * PAGE,
  );
  protected readonly title = computed(() => `${this.pageEnd() - PAGE + 1} – ${this.pageEnd()}`);
  protected readonly rows = computed(() => {
    const first = this.pageEnd() - PAGE + 1;
    const years = Array.from({ length: PAGE }, (_, index) => {
      const value = first + index;
      return { value, off: this.isOff(value) };
    });
    return Array.from({ length: PAGE / COLUMNS }, (_, row) =>
      years.slice(row * COLUMNS, (row + 1) * COLUMNS),
    );
  });
  protected readonly atStart = computed(() => this.pageEnd() - PAGE + 1 <= this.ends().first);
  protected readonly atEnd = computed(() => this.pageEnd() >= this.ends().last);
  protected readonly todayOff = computed(() => this.isOff(this.today()));

  protected pick(year: number | string): void {
    if (!this.isOff(Number(year))) this.picked.emit(Number(year));
  }

  protected page(step: -1 | 1): void {
    if (step < 0 ? this.atStart() : this.atEnd()) return;
    this.current.set(this.clamp(String(Number(this.current()) + step * PAGE)));
  }

  protected target(year: string, event: KeyboardEvent): string | null {
    const column = (Number(year) - (this.pageEnd() - PAGE + 1)) % COLUMNS;
    const steps: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -COLUMNS,
      ArrowDown: COLUMNS,
      Home: -column,
      End: COLUMNS - 1 - column,
      PageUp: -PAGE,
      PageDown: PAGE,
    };
    return event.key in steps ? String(Number(year) + steps[event.key]) : null;
  }

  protected clamp(year: string): string {
    const { first, last } = this.ends();
    return String(Math.min(last, Math.max(first, Number(year))));
  }

  private isOff(year: number): boolean {
    return year !== this.value() && !fmcYearAllowed(this.years(), year);
  }
}
