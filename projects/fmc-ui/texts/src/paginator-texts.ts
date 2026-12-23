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
  // Suggestions of the buttons (U41): what each one does, never its name again
  firstTip: string;
  prevTip: string;
  nextTip: string;
  lastTip: string;
  /** Of a page button, with `{page}`. */
  pageTip: string;
  /** Of the button of the page jump. */
  gotoTip: string;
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
  firstTip: 'Goes back to the start of the list.',
  prevTip: 'Shows the items before these ones.',
  nextTip: 'Shows the items after these ones.',
  lastTip: 'Goes to the end of the list.',
  pageTip: 'Shows the items of page {page}.',
  gotoTip: 'Shows the page whose number you have written.',
};

export const FMC_PAGINATOR_TEXTS = new InjectionToken<FmcPaginatorTexts>('FMC_PAGINATOR_TEXTS', {
  factory: () => FMC_PAGINATOR_TEXTS_EN,
});
