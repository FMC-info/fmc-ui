import { InjectionToken } from '@angular/core';

/**
 * Testi propri dei campi, con il default in inglese. Il progetto multilingua fornisce il token
 * con tutti i testi tradotti (tipo completo: un testo nuovo del pacchetto è un errore di
 * compilazione finché il progetto non lo traduce). Un input del campo, se passato, vince sul
 * token. `{max}` lo sostituisce il campo.
 */
export interface FmcFormTexts {
  showPassword: string;
  hidePassword: string;
  noOptions: string;
  selectAll: string;
  deselectAll: string;
  fileTooLarge: string;
  /** Nome del pallino del tooltip per i lettori di schermo; `{label}` è l'etichetta del campo. */
  moreInfo: string;
}

export const FMC_FORM_TEXTS_EN: FmcFormTexts = {
  showPassword: 'Show password',
  hidePassword: 'Hide password',
  noOptions: 'No options available',
  selectAll: 'Select all',
  deselectAll: 'Deselect all',
  fileTooLarge: 'The file is too large: the limit is {max}.',
  moreInfo: 'More information about {label}',
};

export const FMC_FORM_TEXTS = new InjectionToken<FmcFormTexts>('FMC_FORM_TEXTS', {
  factory: () => FMC_FORM_TEXTS_EN,
});
