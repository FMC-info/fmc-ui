import { InjectionToken } from '@angular/core';

/**
 * Texts of @fmc/ui/record. The default is English, without `$localize`: a project translates them
 * by giving the token `FMC_RECORD_TEXTS` a whole object. `{name}` is who, `{date}` when, already
 * written in the format of the page.
 */
export interface FmcRecordTexts {
  createdByOn: string;
  /** Without a date. */
  createdBy: string;
  /** Without a name. */
  createdOn: string;
  updatedByOn: string;
  updatedBy: string;
  updatedOn: string;
}

export const FMC_RECORD_TEXTS_EN: FmcRecordTexts = {
  createdByOn: 'Created by {name} on {date}',
  createdBy: 'Created by {name}',
  createdOn: 'Created on {date}',
  updatedByOn: 'Updated by {name} on {date}',
  updatedBy: 'Updated by {name}',
  updatedOn: 'Updated on {date}',
};

export const FMC_RECORD_TEXTS = new InjectionToken<FmcRecordTexts>('FMC_RECORD_TEXTS', {
  factory: () => FMC_RECORD_TEXTS_EN,
});
