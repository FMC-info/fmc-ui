import { InjectionToken } from '@angular/core';

const two = (n: number) => String(n).padStart(2, '0');

/**
 * «Today» as «YYYY-MM-DD», read each time it is needed (calendar of the date field). By default the
 * local day of the browser; a site provides its own, e.g. the day of the office (D07). Not a text:
 * it is here so that a site provides it in `app.config.ts` without loading `@fmc/ui/form`.
 */
export const FMC_TODAY = new InjectionToken<() => string>('FMC_TODAY', {
  providedIn: 'root',
  factory: () => () => {
    const now = new Date();
    const year = String(now.getFullYear()).padStart(4, '0');
    return `${year}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  },
});
