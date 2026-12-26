import { isSignal } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { FMC_USERS_TEXTS_EN, type FmcUsersTexts } from '@fmc/ui/texts';

/** Specs only: every text becomes `«key {placeholder}»`, so a test spots a text typed in the component. */
export function markedTexts<T extends object>(base: T): T {
  return Object.fromEntries(
    Object.entries(base).map(([key, value]) => {
      const holes = typeof value === 'string' ? [...new Set(value.match(/\{\w+\}/g) ?? [])] : [];
      return [key, `«${key}${holes.map((hole) => ` ${hole}`).join('')}»`];
    }),
  ) as T;
}

export const MARKED_USERS_TEXTS: FmcUsersTexts = markedTexts(FMC_USERS_TEXTS_EN);

/** Visible or screen-reader text left once the `«...»` text marks and `‹...›` data marks are removed. */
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

// Not walked: DOM, injectors and the HTTP client with its test backend (which holds the test responses)
const NOT_OURS =
  /^(Window|Document|Injector|R3Injector|NodeInjector|EnvironmentInjector|ChainedInjector|ElementRef|ViewRef|ComponentRef|Renderer|DomRenderer|HttpClient|HttpHandler|HttpBackend|HttpXhr|HttpClientTestingBackend|TestRequest|HttpInterceptor|ApplicationRef|NgZone|Console|TestBedImpl|ComponentFixture|DebugElement)/;

/** Looks for a secret in an object's state; `ignore` lists, by class name, properties owned by someone else. */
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
    // Under Vitest `defaultView` is the global of Node, which holds the sources of the tests
    if (value === globalThis || value instanceof Node) return false;
    if (value instanceof Window || value instanceof Event) return false;
    if (value instanceof AbstractControl) return visit(value.getRawValue(), depth + 1);
    if (Array.isArray(value)) return value.some((item) => visit(item, depth + 1));
    if (value instanceof Map || value instanceof Set) {
      return [...value.values()].some((item) => visit(item, depth + 1));
    }
    // The compiler may prefix the class name with `_` and suffix a number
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

/** Everything the browser keeps: storage, cookies, history, address and title. */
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
