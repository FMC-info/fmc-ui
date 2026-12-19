import { InjectionToken } from '@angular/core';

/**
 * Testi dei campi con ricerca (`fmc-autocomplete-field`, `fmc-address-field`), con il default in
 * inglese. Sono in un token a parte e non in `FMC_FORM_TEXTS`: il tipo di `FMC_FORM_TEXTS` è
 * completo (un testo nuovo è un errore di compilazione per chi lo traduce), quindi aggiungerli lì
 * romperebbe i progetti che non usano questi campi. Il progetto che li usa fornisce il token con
 * tutti i testi tradotti. `{count}` lo sostituisce il campo.
 */
export interface FmcSearchFieldTexts {
  /** Nessuna opzione o nessun indirizzo corrisponde a ciò che è scritto. */
  noResults: string;
  /** Richiesta dei suggerimenti in corso. */
  loading: string;
  /** Il servizio dei suggerimenti non risponde: sotto il campo, che resta scrivibile. */
  unavailable: string;
  /** Errore: il testo lasciato nel campo non è una delle opzioni. */
  noMatch: string;
  /** Annuncio ai lettori di schermo quando si apre l'elenco; `{count}` sono i risultati. */
  resultsAvailable: string;
  /** Sotto l'elenco quando le opzioni sono più di quelle mostrate (`maxRows`); `{count}` sono quelle mostrate. */
  moreResults: string;
}

export const FMC_SEARCH_FIELD_TEXTS_EN: FmcSearchFieldTexts = {
  noResults: 'No results',
  loading: 'Searching…',
  unavailable: 'Suggestions are not available: type the address by hand.',
  noMatch: 'Choose one of the options in the list.',
  resultsAvailable: 'Results available: {count}. Use the up and down arrows to browse.',
  moreResults: 'Only the first {count} are shown: keep typing to narrow down.',
};

export const FMC_SEARCH_FIELD_TEXTS = new InjectionToken<FmcSearchFieldTexts>(
  'FMC_SEARCH_FIELD_TEXTS',
  { factory: () => FMC_SEARCH_FIELD_TEXTS_EN },
);
