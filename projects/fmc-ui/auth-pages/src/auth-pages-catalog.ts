import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { of } from 'rxjs';
import { ɵFmcAuthConfigStore } from '@fmc/ui/auth';
import {
  FMC_AUTH_SESSION,
  FMC_LOGIN_FIELD,
  FmcAuthApi,
  type FmcAuthSession,
} from '@fmc/ui/auth-session';
import { FmcLoginPage } from './login-page';
import { CATALOG_LINK } from './page-logic';
import { FmcRecoveryPage } from './recovery-page';
import { FmcResetPasswordPage } from './reset-password-page';

const CATALOG_SESSION: FmcAuthSession = {
  user: signal(null),
  load: () => of({}),
  clear: () => undefined,
  signOut: () => of(undefined),
};

// The catalogue sends nothing: a submitted form just succeeds
const CATALOG_API: Pick<FmcAuthApi, 'login' | 'requestReset' | 'confirmReset'> = {
  login: () => of(null),
  requestReset: () => of(undefined),
  confirmReset: () => of(undefined),
};
const CATALOG_CONFIG: Pick<ɵFmcAuthConfigStore, 'read'> = {
  read: () =>
    Promise.resolve({
      login_field: 'username',
      password_rules: [
        { rule: 'minlength', value: 12, text: 'At least 12 characters' },
        { rule: 'common', text: 'Not a common password' },
      ],
    }),
};

/** For `[fmcCatalogAuthPages]` of `fmc-catalog`; the app of the catalogue needs `provideRouter`. */
@Component({
  selector: 'fmc-auth-pages-catalog',
  imports: [FmcLoginPage, FmcRecoveryPage, FmcResetPasswordPage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: FMC_AUTH_SESSION, useValue: CATALOG_SESSION },
    { provide: FMC_LOGIN_FIELD, useValue: 'username' },
    { provide: FmcAuthApi, useValue: CATALOG_API },
    { provide: ɵFmcAuthConfigStore, useValue: CATALOG_CONFIG },
    { provide: CATALOG_LINK, useValue: { uid: 'x', token: 'y' } },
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
      <fmc-reset-password-page />
    </section>
  `,
})
export class FmcAuthPagesCatalog {}
