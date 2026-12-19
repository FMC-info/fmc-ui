import { InjectionToken } from '@angular/core';

/** An input passed to the paginator wins over this token; the same object also fits `FMC_CRUD_TEXTS.paginator`. */
export interface FmcPaginatorTexts {
  /** Summary, with `{page}`, `{pages}` and `{total}`. */
  report: string;
  nav: string;
  first: string;
  prev: string;
  next: string;
  last: string;
  /** Name of a page button, with `{page}`. */
  page: string;
  size: string;
  goto: string;
  gotoButton: string;
  /** Page out of range, with `{pages}`. */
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
