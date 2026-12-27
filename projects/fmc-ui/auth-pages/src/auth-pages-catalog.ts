import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { of } from 'rxjs';
import {
  FMC_AUTH_SESSION,
  FMC_LOGIN_FIELD,
  FmcAuthApi,
  type FmcAuthSession,
} from '@fmc/ui/auth-session';
import { FmcLoginPage } from './login-page';
import { FmcRecoveryPage } from './recovery-page';

const CATALOG_SESSION: FmcAuthSession = {
  user: signal(null),
  load: () => of({}),
  clear: () => undefined,
  signOut: () => of(undefined),
};

// The catalogue sends nothing: a submitted form just succeeds
const CATALOG_API: Pick<FmcAuthApi, 'login' | 'requestReset'> = {
  login: () => of(null),
  requestReset: () => of(undefined),
};

/** For `[fmcCatalogAuthPages]` of `fmc-catalog`; the app of the catalogue needs `provideRouter`. */
@Component({
  selector: 'fmc-auth-pages-catalog',
  imports: [FmcLoginPage, FmcRecoveryPage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: FMC_AUTH_SESSION, useValue: CATALOG_SESSION },
    { provide: FMC_LOGIN_FIELD, useValue: 'username' },
    { provide: FmcAuthApi, useValue: CATALOG_API },
  ],
  styles: `
    :host {
      display: block;
      --fmc-auth-min-height: auto;
    }
  `,
  template: `
    <section aria-labelledby="fmc-catalog-auth-pages">
      <h2 id="fmc-catalog-auth-pages">Sign-in and recovery pages (&#64;fmc/ui/auth-pages)</h2>
      <p>With the logo of the site, from its configuration.</p>
      <fmc-login-page />
      <fmc-recovery-page />
    </section>
  `,
})
export class FmcAuthPagesCatalog {}
