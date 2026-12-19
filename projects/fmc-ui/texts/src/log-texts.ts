import { InjectionToken } from '@angular/core';

/**
 * Testi di `fmc-log-detail`, con il default in inglese. Il progetto li traduce fornendo il token
 * `FMC_LOG_TEXTS` con un oggetto completo; gli input del componente vincono sul token.
 */
export interface FmcLogTexts {
  /** Nome della tabella delle modifiche per i lettori di schermo. */
  changes: string;
  /** Intestazioni delle colonne: campo, valore prima e valore dopo. */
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
