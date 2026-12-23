import { InjectionToken } from '@angular/core';

/** Only the close button: the text of a toast is written by whoever calls `FmcToastService.add`. */
export interface FmcToastTexts {
  close: string;
  /** Suggestion of the X of a toast and of a message (U41). */
  closeTip: string;
}

export const FMC_TOAST_TEXTS_EN: FmcToastTexts = {
  close: 'Close',
  closeTip: 'Hides this message.',
};

export const FMC_TOAST_TEXTS = new InjectionToken<FmcToastTexts>('FMC_TOAST_TEXTS', {
  factory: () => FMC_TOAST_TEXTS_EN,
});
