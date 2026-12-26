import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import type { FmcYearLimits } from '@fmc/ui/period-memory';
import { FMC_FORM_TEXTS, FMC_PERIOD_TEXTS } from '@fmc/ui/texts';
import { FmcMonthGrid } from './month-grid';
import { FmcYearGrid } from './year-grid';

/**
 * Private, for @fmc/ui/period: what the panel of the picker holds. Here, next to the grids, so that
 * `@defer` keeps them in their own files, also for the date field.
 */
@Component({
  selector: 'fmc-period-panel',
  imports: [FmcMonthGrid, FmcYearGrid],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @defer (on immediate) {
      @if (monthly()) {
        <fmc-month-grid
          hideClear
          [heading]="texts.monthPanel"
          [titleId]="titleId()"
          [value]="month()"
          [kept]="month()"
          [today]="today().slice(0, 7)"
          [todayTip]="texts.thisMonthTip"
          [years]="years()"
          (picked)="pickedMonth.emit($event)"
        />
      } @else {
        <fmc-year-grid
          [heading]="texts.yearPanel"
          [titleId]="titleId()"
          [value]="year()"
          [today]="+today().slice(0, 4)"
          [years]="years()"
          (picked)="pickedYear.emit($event)"
        />
      }
    } @placeholder {
      <div class="fmc-calendar-loading" aria-hidden="true"></div>
    } @error {
      <p class="fmc-field-error fmc-calendar-failed" role="alert">
        {{ formTexts.calendarLoadError }}
      </p>
    }
  `,
})
export class FmcPeriodPanel {
  protected readonly texts = inject(FMC_PERIOD_TEXTS);
  protected readonly formTexts = inject(FMC_FORM_TEXTS);

  /** Months of a year, or years. */
  readonly monthly = input.required<boolean>();
  readonly titleId = input.required<string>();
  /** The chosen month, `YYYY-MM`. */
  readonly month = input.required<string>();
  readonly year = input.required<number>();
  /** `YYYY-MM-DD`. */
  readonly today = input.required<string>();
  readonly years = input<FmcYearLimits | null>(null);
  readonly pickedMonth = output<string>();
  readonly pickedYear = output<number>();
}
