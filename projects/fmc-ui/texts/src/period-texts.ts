import { InjectionToken } from '@angular/core';

/** Texts of the period picker and of the grid of years; the names of the months come from `Intl`. */
export interface FmcPeriodTexts {
  /** Name of the whole picker. */
  group: string;
  /** Name of the group of the modes. */
  modes: string;
  month: string;
  year: string;
  all: string;
  previousMonth: string;
  nextMonth: string;
  previousYear: string;
  nextYear: string;
  /** The arrows of the grid of years. */
  previousYears: string;
  nextYears: string;
  today: string;
  /** Name of the button of the value, with `{period}`. */
  choose: string;
  /** Names of the two panels. */
  monthPanel: string;
  yearPanel: string;
  // Suggestions of the buttons (U41): what each one does, never its name again
  monthTip: string;
  yearTip: string;
  allTip: string;
  previousMonthTip: string;
  nextMonthTip: string;
  previousYearTip: string;
  nextYearTip: string;
  previousYearsTip: string;
  nextYearsTip: string;
  /** Of «Today», by mode. */
  thisMonthTip: string;
  thisYearTip: string;
  /** Of the button of the value, by mode. */
  chooseMonthTip: string;
  chooseYearTip: string;
  // Why a button is off (UI65)
  firstReached: string;
  lastReached: string;
  todayUnavailable: string;
  /** In place of the filter of a management page whose code did not arrive. */
  filterLoadError: string;
}

export const FMC_PERIOD_TEXTS_EN: FmcPeriodTexts = {
  group: 'Period',
  modes: 'Kind of period',
  month: 'Month',
  year: 'Year',
  all: 'All',
  previousMonth: 'Previous month',
  nextMonth: 'Next month',
  previousYear: 'Previous year',
  nextYear: 'Next year',
  previousYears: 'Previous years',
  nextYears: 'Next years',
  today: 'Today',
  choose: 'Choose the period: {period}',
  monthPanel: 'Choose a month',
  yearPanel: 'Choose a year',
  monthTip: 'Counts one month at a time.',
  yearTip: 'Counts a whole year at a time.',
  allTip: 'Shows every period, with no filter.',
  previousMonthTip: 'Moves one month back.',
  nextMonthTip: 'Moves one month forward.',
  previousYearTip: 'Moves one year back.',
  nextYearTip: 'Moves one year forward.',
  previousYearsTip: 'Shows the twelve years before these.',
  nextYearsTip: 'Shows the twelve years after these.',
  thisMonthTip: 'Goes back to the current month.',
  thisYearTip: 'Goes back to the current year.',
  chooseMonthTip: 'Opens the months to pick one.',
  chooseYearTip: 'Opens the years to pick one.',
  firstReached: 'No earlier period can be chosen.',
  lastReached: 'No later period can be chosen.',
  todayUnavailable: 'The current period cannot be chosen here.',
  filterLoadError: 'The period filter could not be loaded. Reload the page.',
};

export const FMC_PERIOD_TEXTS = new InjectionToken<FmcPeriodTexts>('FMC_PERIOD_TEXTS', {
  factory: () => FMC_PERIOD_TEXTS_EN,
});
