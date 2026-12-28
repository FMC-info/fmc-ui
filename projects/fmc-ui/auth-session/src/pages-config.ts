import type { HttpContext } from '@angular/common/http';
import { InjectionToken } from '@angular/core';

/** Route paths of the pages, without the leading slash. */
export interface FmcAuthPaths {
  login: string;
  recovery: string;
  /** Where the link of the reset email points. */
  reset: string;
  forcedChange: string;
}

export const FMC_AUTH_PATHS: Readonly<FmcAuthPaths> = {
  login: 'login',
  recovery: 'forgot-password',
  reset: 'reset-password',
  forcedChange: 'change-password',
};

export interface FmcAuthLogo {
  src: string;
  alt: string;
  /** Size of the file, to keep its room while it loads. */
  width?: number;
  height?: number;
}

/** What a site changes of the pages of `@fmc/ui/auth-pages` (AU01: logo, paths, legal links). */
export interface FmcAuthPagesConfig {
  logo?: FmcAuthLogo;
  /** Name of the site, written where the logo would be when there is none. */
  title?: string;
  paths?: Partial<FmcAuthPaths>;
  /** Where sign-in goes without a `returnUrl`; default `/`. */
  home?: string;
  /** `false`: no «forgot your password» link, no recovery route and no new-password route. */
  recovery?: boolean;
  /** AU09: addresses of the policies, for the sentence under the sign-in button. */
  legal?: { privacy: string; cookies?: string };
  /** Context of the requests of the pages: the site's interceptor knows the page tells the error. */
  context?: () => HttpContext;
  /** The same for who has a session open (forced change, profile); default `context`. */
  sessionContext?: () => HttpContext;
}

export const FMC_AUTH_PAGES = new InjectionToken<FmcAuthPagesConfig>('FMC_AUTH_PAGES', {
  providedIn: 'root',
  factory: () => ({}),
});

export function fmcAuthPaths(config: FmcAuthPagesConfig): FmcAuthPaths {
  return { ...FMC_AUTH_PATHS, ...config.paths };
}
