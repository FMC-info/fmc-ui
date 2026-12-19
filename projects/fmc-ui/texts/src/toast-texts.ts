import { InjectionToken } from '@angular/core';

/**
 * Testi di `fmc-toast`, con il default in inglese. Il progetto li traduce fornendo il token
 * `FMC_TOAST_TEXTS` con un oggetto completo; l'input `closeLabel` del componente vince sul token.
 * Il testo di un avviso lo scrive chi lo manda (`FmcToastService.add`), non questo token.
 */
export interface FmcToastTexts {
  /** Nome della X che chiude un avviso. */
  close: string;
}

export const FMC_TOAST_TEXTS_EN: FmcToastTexts = {
  close: 'Close',
};

export const FMC_TOAST_TEXTS = new InjectionToken<FmcToastTexts>('FMC_TOAST_TEXTS', {
  factory: () => FMC_TOAST_TEXTS_EN,
});
