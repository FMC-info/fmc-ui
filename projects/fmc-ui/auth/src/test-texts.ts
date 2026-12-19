import { FMC_AUTH_TEXTS_EN, type FmcAuthTexts } from '@fmc/ui/texts';

/** Specs only: every text becomes `«key»`, so a test spots a text typed in the component. */
export function markedTexts<T extends object>(base: T): T {
  return Object.fromEntries(
    Object.entries(base).map(([key, value]) => [
      key,
      typeof value === 'string' && value.includes('{min}') ? `«${key} {min}»` : `«${key}»`,
    ]),
  ) as T;
}

export const MARKED_AUTH_TEXTS: FmcAuthTexts = markedTexts(FMC_AUTH_TEXTS_EN);

/** All visible or screen-reader text (content and attributes) left once the `«...»` marks are removed. */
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
