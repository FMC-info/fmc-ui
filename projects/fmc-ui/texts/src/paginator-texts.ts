import { InjectionToken } from '@angular/core';

/**
 * Testi del paginatore, con il default in inglese. Il progetto li traduce fornendo il token
 * `FMC_PAGINATOR_TEXTS` con un oggetto completo; un input passato al componente vince sul token.
 * Segnaposto: `{page}`, `{pages}` e `{total}` li sostituisce il paginatore. Sotto la tabella delle
 * pagine CRUD lo stesso oggetto si fornisce anche come `paginator` di `FMC_CRUD_TEXTS`.
 */
export interface FmcPaginatorTexts {
  /** Resoconto, con `{page}`, `{pages}` e `{total}`. */
  report: string;
  nav: string;
  first: string;
  prev: string;
  next: string;
  last: string;
  /** Nome del pulsante di una pagina, con `{page}`. */
  page: string;
  size: string;
  goto: string;
  gotoButton: string;
  /** Pagina fuori intervallo, con `{pages}`. */
  gotoError: string;
}

export const FMC_PAGINATOR_TEXTS_EN: FmcPaginatorTexts = {
  report: 'Page {page} of {pages} · {total} items',
  nav: 'Pagination',
  first: 'First page',
  prev: 'Previous page',
  next: 'Next page',
  last: 'Last page',
  page: 'Page {page}',
  size: 'Rows per page',
  goto: 'Go to page',
  gotoButton: 'Go',
  gotoError: 'Enter a page from 1 to {pages}.',
};

export const FMC_PAGINATOR_TEXTS = new InjectionToken<FmcPaginatorTexts>('FMC_PAGINATOR_TEXTS', {
  factory: () => FMC_PAGINATOR_TEXTS_EN,
});
