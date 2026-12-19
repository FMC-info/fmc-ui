import { InjectionToken, type Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';

/*
 * Aiuti dei test sui testi del pacchetto (G03): nessun testo visibile è scritto dentro un
 * componente, tutti passano dai token `*_TEXTS`.
 *
 * Il metodo: ogni token di testi riceve un oggetto della stessa forma in cui ogni stringa diventa
 * `«NOME_TOKEN.chiave»` (con i segnaposto `{...}` del default dentro le virgolette), e i dati dello
 * scenario si scrivono `‹così›`. Tolti i pezzi marcati, in un DOM che usa solo i token non resta
 * nessuna lettera: quelle che restano sono testi scritti fissi nel componente.
 */

/** Il nome di un export che contiene questo pezzo è un token di testi (`FMC_TABLE_TEXTS`...). */
const TEXTS_TOKEN_NAME = '_TEXTS';

/** Un token di testi trovato negli export dei punti di ingresso. */
export interface TextsToken {
  /** Nome dell'export, che dà il prefisso dei marcatori. */
  name: string;
  token: InjectionToken<unknown>;
  /** Il valore marcato da fornire al posto del default. */
  marked: unknown;
}

/** Un modulo di un punto di ingresso, come lo dà `import * as`. */
export type EntryPointModule = Readonly<Record<string, unknown>>;

/** `{chiave}` dei segnaposto di un testo, ognuno una volta, nell'ordine in cui compaiono. */
function placeholdersOf(text: string): string[] {
  return [...new Set(text.match(/\{\w+\}/g) ?? [])];
}

/**
 * La stessa forma del default, ma ogni stringa è `«percorso {segnaposto}»`. Le funzioni (un
 * testo che dipende da un numero) rispondono `«percorso»` con gli argomenti dentro `‹›`.
 */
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

/**
 * I token di testi di tutti i punti di ingresso. Un token riesportato da più punti di ingresso
 * (arriverà `@fmc/ui/texts`, che li riesporta tutti) conta una volta sola: si confronta per
 * identità, non per nome. `FMC_TABLE_FORMATS` e gli altri token che non sono testi non entrano.
 */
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

/** I provider che mettono i testi marcati al posto dei default. */
export function textsProviders(tokens: readonly TextsToken[]): Provider[] {
  return tokens.map(({ token, marked }) => ({ provide: token, useValue: marked }));
}

// ── Il controllo ────────────────────────────────────────────────────────────────

const MARKED = /«[^«»]*»|‹[^‹›]*›/g;

/** Toglie i pezzi marcati, anche annidati («testo con un ‹dato›»), finché ce ne sono. */
export function stripMarkers(text: string): string {
  let current = text;
  for (;;) {
    const next = current.replace(MARKED, '');
    if (next === current) return current;
    current = next;
  }
}

/** Lingua di prova degli scenari: l'ora è a 24 ore e le date sono cifre, senza AM e PM. */
export const SCENARIO_LOCALE = 'it';

/**
 * Nomi che non sono testi del pacchetto ma dati della lingua: vengono da `Intl` con `LOCALE_ID`
 * (mesi e giorni scritti dal browser nella lingua della pagina). Solo questi, calcolati.
 */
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
  // I componenti scrivono i nomi con l'iniziale maiuscola («Gennaio», «Lunedì»)
  for (const name of [...names])
    names.add(name.charAt(0).toLocaleUpperCase(locale) + name.slice(1));
  return [...names].filter(Boolean);
}

/** Un testo che non è di nessun token ma non si può mettere in un token, con il motivo. */
export interface TechnicalText {
  pattern: RegExp;
  reason: string;
}

/**
 * Le sole eccezioni: nomi propri e unità tecniche scritti dal componente (G04). Tenerlo corto: una
 * voce nuova è una decisione, non un modo di far passare il test.
 */
export const TECHNICAL_TEXTS: readonly TechnicalText[] = [
  {
    // Peso di un file scritto da `formatFileSize` («820 B», «12 KB», «1,5 MB»)
    pattern: /(?<=\d\s?)(?:KB|MB|B)(?![\p{L}])/gu,
    reason: 'unit of a file size (G04)',
  },
];

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Il testo che resta dopo aver tolto marcatori, nomi della lingua e unità tecniche, se contiene
 * ancora delle lettere (un testo scritto fisso); altrimenti `null`.
 */
export function fixedTextIn(text: string, names: readonly string[] = localeNames()): string | null {
  let rest = stripMarkers(text);
  if (names.length) {
    // Parola intera: `\b` non conosce le lettere accentate («Lunedì»)
    const words = names.map(escapeRegExp).join('|');
    rest = rest.replace(new RegExp(`(?<![\\p{L}])(?:${words})(?![\\p{L}])`, 'gu'), '');
  }
  for (const { pattern } of TECHNICAL_TEXTS) rest = rest.replace(pattern, '');
  return /\p{L}/u.test(rest) ? text.trim() : null;
}

/** Gli attributi che il lettore di schermo o il browser mostrano come testo. */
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

/** Una violazione: dove sta nella pagina e il testo trovato. */
export interface DomFinding {
  where: string;
  text: string;
}

function describeElement(element: Element): string {
  const classes = [...element.classList].slice(0, 2).join('.');
  return `<${element.tagName.toLowerCase()}${classes ? `.${classes}` : ''}${element.id ? `#${element.id}` : ''}>`;
}

/**
 * Tutti i testi che `root` mostra: nodi di testo (non di `script` e `style`) e gli attributi che
 * si leggono come testo. Guarda anche dentro i `<dialog>` e le parti aggiunte al body.
 */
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

/** Tutti i testi scritti fissi in `root` (vedi `shownTextsIn`). */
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

// ── Le chiavi dei token che si vedono ───────────────────────────────────────────

/** `NOME_TOKEN.chiave` di ogni marcatore `«…»` di un testo. */
export function keysIn(text: string): string[] {
  return [...text.matchAll(/«([^\s«»‹›]+)/g)].map((match) => match[1]);
}

/**
 * Le chiavi di tutti i testi dei token (`FMC_TABLE_TEXTS.sortBy`, `FMC_CRUD_TEXTS.paginator.first`):
 * le foglie dell'oggetto marcato. Servono a vedere quali non si mostrano in nessuno stato.
 */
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
