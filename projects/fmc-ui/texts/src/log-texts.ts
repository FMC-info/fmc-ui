import { InjectionToken } from '@angular/core';

/** The inputs of `fmc-log-detail` win over this token. */
export interface FmcLogTexts {
  /** Name of the changes table for screen readers. */
  changes: string;
  field: string;
  before: string;
  after: string;
}

export const FMC_LOG_TEXTS_EN: FmcLogTexts = {
  changes: 'Changes',
  field: 'Field',
  before: 'Before',
  after: 'After',
};

export const FMC_LOG_TEXTS = new InjectionToken<FmcLogTexts>('FMC_LOG_TEXTS', {
  factory: () => FMC_LOG_TEXTS_EN,
});
