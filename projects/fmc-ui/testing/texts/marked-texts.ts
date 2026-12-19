import { InjectionToken, type Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';

// G03 method: each token string becomes «TOKEN.key» and scenario data ‹like this›; letters left over are fixed texts.

const TEXTS_TOKEN_NAME = '_TEXTS';

export interface TextsToken {
  name: string;
  token: InjectionToken<unknown>;
  /** The marked value to provide in place of the default. */
  marked: unknown;
}

export type EntryPointModule = Readonly<Record<string, unknown>>;

function placeholdersOf(text: string): string[] {
  return [...new Set(text.match(/\{\w+\}/g) ?? [])];
}

/** Functions answer «path» with their arguments inside ‹›. */
export function markValue(path: string, value: unknown): unknown {
  if (typeof value === 'string') {
    const holes = placeholdersOf(value);
    return `«${path}${holes.length ? ` ${holes.join(' ')}` : ''}»`;
  }
  if (typeof value === 'function') {
    return (...args: unknown[]) => `«${path}${args.map((arg) => ` ‹${String(arg)}›`).join('')}»`;
  }
  if (Array.isArray(value)) return value.map((item, index) => markValue(`${path}[${index}]`, item));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, markValue(`${path}.${key}`, item)]),
    );
  }
  return value;
}

/** A token re-exported by several entry points counts once: compared by identity, not by name. */
export function collectTextsTokens(
  modules: Readonly<Record<string, EntryPointModule>>,
): TextsToken[] {
  const found = new Map<InjectionToken<unknown>, string>();
  for (const exported of Object.values(modules)) {
    for (const [name, value] of Object.entries(exported)) {
      if (!name.includes(TEXTS_TOKEN_NAME) || !(value instanceof InjectionToken)) continue;
      if (!found.has(value)) found.set(value, name);
    }
  }
  TestBed.configureTestingModule({});
  try {
    return [...found].map(([token, name]) => {
      let defaults: unknown;
      try {
        defaults = TestBed.inject(token);
      } catch (error) {
        throw new Error(`${name}: the token has no default to take the shape of the texts from`, {
          cause: error,
        });
      }
      return { name, token, marked: markValue(name, defaults) };
    });
  } finally {
    TestBed.resetTestingModule();
  }
}

export function textsProviders(tokens: readonly TextsToken[]): Provider[] {
  return tokens.map(({ token, marked }) => ({ provide: token, useValue: marked }));
}

const MARKED = /«[^«»]*»|‹[^‹›]*›/g;

/** Markers can be nested («text with a ‹datum›»), so strip until nothing changes. */
export function stripMarkers(text: string): string {
  let current = text;
  for (;;) {
    const next = current.replace(MARKED, '');
    if (next === current) return current;
    current = next;
  }
}

/** 24-hour clock and numeric dates, without AM and PM. */
export const SCENARIO_LOCALE = 'it';

/** Month and weekday names come from `Intl`, not from the package texts. */
export function localeNames(locale: string = SCENARIO_LOCALE): string[] {
  const names = new Set<string>();
  for (const month of ['long', 'short'] as const) {
    const format = new Intl.DateTimeFormat(locale, { month, timeZone: 'UTC' });
    for (let i = 0; i < 12; i++) names.add(format.format(new Date(Date.UTC(2026, i, 15))));
  }
  for (const weekday of ['long', 'short'] as const) {
    const format = new Intl.DateTimeFormat(locale, { weekday, timeZone: 'UTC' });
    for (let i = 0; i < 7; i++) names.add(format.format(new Date(Date.UTC(2024, 0, 1 + i))));
  }
  // Components capitalize these names
  for (const name of [...names])
    names.add(name.charAt(0).toLocaleUpperCase(locale) + name.slice(1));
  return [...names].filter(Boolean);
}

export interface TechnicalText {
  pattern: RegExp;
  reason: string;
}

/** G04: proper names and technical units only; a new entry is a decision, not a way to pass. */
export const TECHNICAL_TEXTS: readonly TechnicalText[] = [
  {
    pattern: /(?<=\d\s?)(?:KB|MB|B)(?![\p{L}])/gu,
    reason: 'unit of a file size (G04)',
  },
];

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The text left after removing markers, locale names and units if it still has letters, else null. */
export function fixedTextIn(text: string, names: readonly string[] = localeNames()): string | null {
  let rest = stripMarkers(text);
  if (names.length) {
    // Whole word: `\b` does not know accented letters
    const words = names.map(escapeRegExp).join('|');
    rest = rest.replace(new RegExp(`(?<![\\p{L}])(?:${words})(?![\\p{L}])`, 'gu'), '');
  }
  for (const { pattern } of TECHNICAL_TEXTS) rest = rest.replace(pattern, '');
  return /\p{L}/u.test(rest) ? text.trim() : null;
}

/** Attributes that a screen reader or the browser shows as text. */
export const TEXT_ATTRIBUTES = [
  'aria-label',
  'title',
  'placeholder',
  'alt',
  'data-tip',
  'aria-valuetext',
  'aria-roledescription',
  'aria-description',
  'aria-placeholder',
  'aria-braillelabel',
  'aria-brailleroledescription',
  'label',
] as const;

export interface DomFinding {
  where: string;
  text: string;
}

function describeElement(element: Element): string {
  const classes = [...element.classList].slice(0, 2).join('.');
  return `<${element.tagName.toLowerCase()}${classes ? `.${classes}` : ''}${element.id ? `#${element.id}` : ''}>`;
}

/** Text nodes (not script and style) and text attributes, also inside `<dialog>`. */
export function shownTextsIn(root: ParentNode): DomFinding[] {
  const shown: DomFinding[] = [];
  const doc = (root as Node).ownerDocument ?? (root as Document);
  const walker = doc.createTreeWalker(root as Node, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent || /^(?:script|style)$/i.test(parent.tagName)) continue;
    const text = node.textContent ?? '';
    if (text.trim()) shown.push({ where: `text in ${describeElement(parent)}`, text });
  }
  for (const element of Array.from(root.querySelectorAll('*'))) {
    for (const attribute of TEXT_ATTRIBUTES) {
      const value = element.getAttribute(attribute);
      if (value?.trim())
        shown.push({ where: `${attribute} of ${describeElement(element)}`, text: value });
    }
  }
  return shown;
}

export function findFixedTextsIn(
  root: ParentNode,
  names: readonly string[] = localeNames(),
): DomFinding[] {
  const findings: DomFinding[] = [];
  for (const { where, text } of shownTextsIn(root)) {
    const fixed = fixedTextIn(text, names);
    if (fixed !== null) findings.push({ where, text: fixed });
  }
  return findings;
}

/** `TOKEN.key` of every «…» marker of a text. */
export function keysIn(text: string): string[] {
  return [...text.matchAll(/«([^\s«»‹›]+)/g)].map((match) => match[1]);
}

/** The leaves of the marked object, to find which texts are never shown in any state. */
export function tokenKeys(tokens: readonly TextsToken[]): string[] {
  const keys: string[] = [];
  const walk = (value: unknown): void => {
    if (typeof value === 'function') value = (value as () => string)();
    if (typeof value === 'string') keys.push(...keysIn(value));
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === 'object') Object.values(value).forEach(walk);
  };
  for (const { marked } of tokens) walk(marked);
  return keys;
}
