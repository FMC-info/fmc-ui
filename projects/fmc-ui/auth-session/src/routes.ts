import { inject, type Type } from '@angular/core';
// Types only: the site has the router, this entry point must not import it (U42)
import type { CanActivateFn, CanDeactivateFn, Route, Routes } from '@angular/router';
import { FMC_AUTH_PAGES_TEXTS, type FmcAuthPagesTexts } from '@fmc/ui/texts';
import { type FmcAuthPagesConfig, fmcAuthPaths } from './pages-config';

type Leaving = { canLeave?: () => boolean | Promise<boolean> } | null;

// U29: the page answers, so this entry point stays light; a page that does not say is let go
const askPage: CanDeactivateFn<unknown> = (page) => (page as Leaving)?.canLeave?.() ?? true;

/** What `() => import('@fmc/ui/auth-pages')` gives. */
export interface FmcAuthPageComponents {
  FmcLoginPage: Type<unknown>;
  FmcRecoveryPage: Type<unknown>;
  FmcResetPasswordPage: Type<unknown>;
  FmcForcedChangePage: Type<unknown>;
}

export interface FmcAuthRoutesOptions {
  /** `() => import('@fmc/ui/auth-pages')`: written by the site, so the pages stay lazy. */
  pages: () => Promise<FmcAuthPageComponents>;
  /** The object given to `FMC_AUTH_PAGES`: its paths and `recovery` decide the routes. */
  config?: FmcAuthPagesConfig;
  /** Guards of sign-in, recovery and new password: pages for who has no session. */
  guestGuards?: CanActivateFn[];
  /** Guards of the forced change: a page for who has a temporary password. */
  forcedChangeGuards?: CanActivateFn[];
  /** The title of the browser tab from the name of the page. */
  pageTitle?: (page: string) => string;
}

/** The lazy routes of the pages of accounts, to spread in the routes of the site. */
export function fmcAuthRoutes(options: FmcAuthRoutesOptions): Routes {
  const config = options.config ?? {};
  const paths = fmcAuthPaths(config);
  const route = (
    path: string,
    text: keyof FmcAuthPagesTexts,
    page: keyof FmcAuthPageComponents,
    guards: CanActivateFn[] | undefined,
  ): Route => ({
    path,
    title: () => {
      const name = inject(FMC_AUTH_PAGES_TEXTS)[text];
      return options.pageTitle ? options.pageTitle(name) : name;
    },
    canActivate: guards ?? [],
    loadComponent: () => options.pages().then((pages) => pages[page]),
  });
  return [
    // The first set-up of the second factor shows its backup codes on the sign-in page
    {
      ...route(paths.login, 'loginTitle', 'FmcLoginPage', options.guestGuards),
      canDeactivate: [askPage],
    },
    ...(config.recovery === false
      ? []
      : [
          route(paths.recovery, 'recoveryTitle', 'FmcRecoveryPage', options.guestGuards),
          route(paths.reset, 'resetTitle', 'FmcResetPasswordPage', options.guestGuards),
        ]),
    route(
      paths.forcedChange,
      'forcedChangeTitle',
      'FmcForcedChangePage',
      options.forcedChangeGuards,
    ),
  ];
}
