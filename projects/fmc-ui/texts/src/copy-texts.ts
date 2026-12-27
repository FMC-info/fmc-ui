import { InjectionToken } from '@angular/core';

/** Texts of `fmc-copy-value` (`@fmc/ui/clipboard`); a new key is a compile error until translated. */
export interface FmcCopyTexts {
  /** Accessible name of the button, with `{label}`, the label of the value. */
  copy: string;
  /** Suggestion of the button (U41). */
  copyTip: string;
  copied: string;
  copyFailed: string;
}

export const FMC_COPY_TEXTS_EN: FmcCopyTexts = {
  copy: 'Copy {label}',
  copyTip: 'Puts this value on the clipboard, to paste it where you need.',
  copied: 'Copied.',
  copyFailed: 'Not copied: select the value and copy it by hand.',
};

export const FMC_COPY_TEXTS = new InjectionToken<FmcCopyTexts>('FMC_COPY_TEXTS', {
  factory: () => FMC_COPY_TEXTS_EN,
});
