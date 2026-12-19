import { isSignal } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { FMC_USERS_TEXTS_EN, type FmcUsersTexts } from '@fmc/ui/texts';

/**
 * Solo per gli spec. Testi di prova: ogni valore diventa `«chiave {segnaposto}»`, come negli
 * scenari dei testi, così un test riconosce da quale chiave arriva un testo e trova subito quelli
 * scritti nel componente invece di prenderli dal token. Il segnaposto `{name}` lo sostituisce il
 * componente: `«disableTitle {name}»` diventa `«disableTitle rossi»`.
 */
export function markedTexts<T extends object>(base: T): T {
  return Object.fromEntries(
    Object.entries(base).map(([key, value]) => {
      const holes = typeof value === 'string' ? [...new Set(value.match(/\{\w+\}/g) ?? [])] : [];
      return [key, `«${key}${holes.map((hole) => ` ${hole}`).join('')}»`];
    }),
  ) as T;
}

export const MARKED_USERS_TEXTS: FmcUsersTexts = markedTexts(FMC_USERS_TEXTS_EN);

/**
 * Tutto il testo visibile o letto da un lettore di schermo (testo e attributi), senza i pezzi
 * marcati `«...»` dei testi e `‹...›` dei dati di prova.
 */
export function textOutsideMarks(host: ParentNode): string[] {
  const left: string[] = [];
  const check = (text: string | null | undefined): void => {
    const rest = (text ?? '').replace(/«[^»]*»|‹[^›]*›/g, '').trim();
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
  walk(host as Node);
  return left;
}

// Chi non è nostro non si attraversa: nodi, finestre, iniettori, il client HTTP e il suo banco di
// prova (che tiene le richieste del test, e con esse le risposte di prova)
const NOT_OURS =
  /^(Window|Document|Injector|R3Injector|NodeInjector|EnvironmentInjector|ChainedInjector|ElementRef|ViewRef|ComponentRef|Renderer|DomRenderer|HttpClient|HttpHandler|HttpBackend|HttpXhr|HttpClientTestingBackend|TestRequest|HttpInterceptor|ApplicationRef|NgZone|Console|TestBedImpl|ComponentFixture|DebugElement)/;

/**
 * Cerca un segreto nello stato di un oggetto: segnali (anche quelli calcolati), form, oggetti
 * semplici, array e istanze di classe (componenti, servizi che la pagina possiede), ma non il DOM
 * né i servizi dell'applicazione. Una richiesta di un segnale che non si può leggere (un input
 * obbligatorio non ancora dato) si salta. `ignore`: per nome di classe, le proprietà da non
 * guardare (l'input di un componente figlio lo tiene chi glielo ha dato, non il figlio).
 */
export function holdsSecret(
  root: object,
  secrets: readonly string[],
  ignore: Readonly<Record<string, readonly string[]>> = {},
): boolean {
  const seen = new WeakSet<object>();
  const visit = (value: unknown, depth: number): boolean => {
    if (typeof value === 'string') return secrets.some((secret) => value.includes(secret));
    if (typeof value === 'function') {
      if (!isSignal(value)) return false;
      try {
        return visit(value(), depth + 1);
      } catch {
        return false;
      }
    }
    if (!value || typeof value !== 'object' || depth > 12 || seen.has(value)) return false;
    seen.add(value);
    if (value instanceof Node || value instanceof Window || value instanceof Event) return false;
    if (value instanceof AbstractControl) return visit(value.getRawValue(), depth + 1);
    if (Array.isArray(value)) return value.some((item) => visit(item, depth + 1));
    if (value instanceof Map || value instanceof Set) {
      return [...value.values()].some((item) => visit(item, depth + 1));
    }
    // Il compilatore può dare alla classe un `_` davanti e un numero in fondo
    const name = (Object.getPrototypeOf(value)?.constructor?.name ?? '')
      .replace(/^_+/, '')
      .replace(/\d+$/, '');
    if (NOT_OURS.test(name)) return false;
    const skipped = ignore[name] ?? [];
    return Reflect.ownKeys(value).some((key) => {
      if (typeof key === 'string' && skipped.includes(key)) return false;
      let item: unknown;
      try {
        item = (value as Record<PropertyKey, unknown>)[key];
      } catch {
        return false;
      }
      return visit(item, depth + 1);
    });
  };
  return visit(root, 0);
}

/** Tutto ciò che il browser conserva: archivi, cookie, cronologia, indirizzo e titolo. */
export function browserTraces(): string {
  return JSON.stringify([
    Object.entries(localStorage),
    Object.entries(sessionStorage),
    document.cookie,
    history.state,
    location.href,
    document.title,
  ]);
}
