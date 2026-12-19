import { FMC_AUTH_TEXTS_EN, type FmcAuthTexts } from '@fmc/ui/texts';

/**
 * Solo per gli spec. Testi di prova: ogni valore diventa `«chiave»` (con ` {min}` accodato dove
 * il testo inglese ha il segnaposto), così un test riconosce da quale chiave arriva un testo e
 * trova subito quelli scritti nel componente invece di prenderli dal token.
 */
export function markedTexts<T extends object>(base: T): T {
  return Object.fromEntries(
    Object.entries(base).map(([key, value]) => [
      key,
      typeof value === 'string' && value.includes('{min}') ? `«${key} {min}»` : `«${key}»`,
    ]),
  ) as T;
}

export const MARKED_AUTH_TEXTS: FmcAuthTexts = markedTexts(FMC_AUTH_TEXTS_EN);

/** Tutto il testo visibile o letto da un lettore di schermo (testo e attributi), senza i `«...»`. */
export function textOutsideMarks(host: HTMLElement): string[] {
  const left: string[] = [];
  const check = (text: string | null | undefined): void => {
    const rest = (text ?? '').replace(/«[^»]*»/g, '').trim();
    if (/\p{L}/u.test(rest)) left.push(rest);
  };
  const walk = (node: Node): void => {
    if (node.nodeType === Node.TEXT_NODE) check(node.textContent);
    if (node instanceof Element) {
      for (const name of ['aria-label', 'title', 'placeholder', 'alt', 'aria-description']) {
        check(node.getAttribute(name));
      }
    }
    node.childNodes.forEach(walk);
  };
  walk(host);
  return left;
}
