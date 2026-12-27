import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { of } from 'rxjs';
import { ɵFmcAuthConfigStore } from '@fmc/ui/auth';
import {
  FMC_AUTH_SESSION,
  FMC_LOGIN_FIELD,
  FMC_PROFILE,
  FmcAuthApi,
  type FmcAuthSession,
  type FmcProfileConfig,
} from '@fmc/ui/auth-session';
import { FmcMfaApi, type FmcMfaStatus } from '@fmc/ui/mfa';
import { FmcProfilePage } from './profile-page';

const CATALOG_SESSION: FmcAuthSession = {
  user: signal({}),
  load: () => of({}),
  clear: () => undefined,
  signOut: () => of(undefined),
};

const CATALOG_PROFILE: FmcProfileConfig = {
  fields: () => [
    { label: 'Username', value: 'jane.doe' },
    { label: 'Email', value: null },
    { label: 'Name', value: 'Jane Doe' },
  ],
};

const CATALOG_STATUS: FmcMfaStatus = {
  required: false,
  allowed: ['totp', 'passkey'],
  registered: ['totp'],
  passkeys: [{ id: 1, name: 'Laptop', created_at: '2026-03-05T10:00:00Z', last_used_at: null }],
  backup_codes_left: 8,
  stored: { totp: true, passkeys: 1 },
};

// The catalogue sends nothing: the page reads these answers and a change just succeeds
const CATALOG_API: Pick<FmcAuthApi, 'setPassword'> = { setPassword: () => of(undefined) };
const CATALOG_MFA: Pick<FmcMfaApi, 'status'> = { status: () => of(CATALOG_STATUS) };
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

/** For `[fmcCatalogProfile]` of `fmc-catalog`; the app of the catalogue needs `provideRouter`. */
@Component({
  selector: 'fmc-profile-catalog',
  imports: [FmcProfilePage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: FMC_AUTH_SESSION, useValue: CATALOG_SESSION },
    { provide: FMC_PROFILE, useValue: CATALOG_PROFILE },
    { provide: FMC_LOGIN_FIELD, useValue: 'username' },
    { provide: FmcAuthApi, useValue: CATALOG_API },
    { provide: FmcMfaApi, useValue: CATALOG_MFA },
    { provide: ɵFmcAuthConfigStore, useValue: CATALOG_CONFIG },
  ],
  styles: `
    :host {
      display: block;
    }
  `,
  template: `
    <section aria-labelledby="fmc-catalog-profile">
      <h2 id="fmc-catalog-profile">Profile page (&#64;fmc/ui/profile)</h2>
      <p>With the fields of a user as a site declares them, and both second factors on.</p>
      <fmc-profile-page />
    </section>
  `,
})
export class FmcProfileCatalog {}
