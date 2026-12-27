import { InjectionToken } from '@angular/core';

/** The text of a toast is written by whoever adds it: here only what the service and the box add. */
export interface FmcToastTexts {
  close: string;
  /** Suggestion of the X of a toast and of a message (U41). */
  closeTip: string;
  /** A toast about a record (`addForRecord`), with `{name}` and `{outcome}`. */
  recordOutcome: string;
  /** An error that arrives after `clear()`: it names no record and carries no detail. */
  failedAfterClear: string;
}

export const FMC_TOAST_TEXTS_EN: FmcToastTexts = {
  close: 'Close',
  closeTip: 'Hides this message.',
  recordOutcome: '{name}: {outcome}',
  failedAfterClear: 'A change did not complete.',
};

export const FMC_TOAST_TEXTS = new InjectionToken<FmcToastTexts>('FMC_TOAST_TEXTS', {
  factory: () => FMC_TOAST_TEXTS_EN,
});
