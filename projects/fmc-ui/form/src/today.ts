import { InjectionToken } from '@angular/core';
import { fmcDayOf } from './date-text';

/**
 * «Today» as «YYYY-MM-DD», read each time it is needed (calendar of the date field). By default the
 * local day of the browser; a site provides its own, e.g. the day of the office (D07).
 */
export const FMC_TODAY = new InjectionToken<() => string>('FMC_TODAY', {
  providedIn: 'root',
  factory: () => () => fmcDayOf(new Date()),
});
