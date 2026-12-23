/**
 * U42: the address of a card of the dashboard, and the router that follows it.
 *
 * `@angular/router` is an optional peer, so this entry point never imports it: the address is
 * written here, and the app hands over its `Router`. A dynamic `import()` would ask for no line in
 * the app, but it keeps the whole router out of tree shaking, and breaks `ng serve` without
 * prebundling in an app that does not have the package.
 */
import { InjectionToken, type Provider, type Type } from '@angular/core';

/** The page a card leads to, from the root of the app: `'/jobs'` or `['/clients', id]`. */
export type FmcStatPath = string | readonly (string | number)[];

/** The query of that address; empty values are left out. */
export type FmcStatFilters = Readonly<Record<string, string | number | boolean | null | undefined>>;

/** What the cards need of the router: the `Router` of `@angular/router` has it. */
export interface FmcStatRouter {
  navigateByUrl(url: string): Promise<boolean>;
}

export const FMC_STAT_ROUTER = new InjectionToken<FmcStatRouter>('FMC_STAT_ROUTER');

/**
 * In the providers of the app, beside `provideRouter`: `provideFmcStatLinks(Router)`. The linked
 * cards then navigate without loading the page anew.
 */
export function provideFmcStatLinks(router: Type<FmcStatRouter>): Provider {
  return { provide: FMC_STAT_ROUTER, useExisting: router };
}

// The router reads brackets in a path as outlets: there they are written encoded
const segment = (text: string) =>
  encodeURIComponent(text).replace(/[()]/g, (bracket) => (bracket === '(' ? '%28' : '%29'));

/** `'/jobs?status=open'`, without base href; null with no path. */
export function fmcStatUrl(
  path: FmcStatPath | null | undefined,
  filters: FmcStatFilters | null | undefined,
): string | null {
  if (!path?.length) return null;
  const segments = (typeof path === 'string' ? [path] : path)
    .flatMap((part) => String(part).split('/'))
    .filter(Boolean)
    .map(segment);
  const query = Object.entries(filters ?? {})
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&');
  return `/${segments.join('/')}${query ? `?${query}` : ''}`;
}
