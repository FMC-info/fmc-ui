import { inject, Injectable, InjectionToken, signal, type Signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { FMC_AUTH_TEXTS, type FmcAuthTexts } from '@fmc/ui/texts';
import { FmcAuthApi, type FmcAuthConfig, type FmcLoginField } from './auth-api';

/** A project that already knows the login field provides it here: no request to `config/`. */
export const FMC_LOGIN_FIELD = new InjectionToken<FmcLoginField | null>('FMC_LOGIN_FIELD', {
  factory: () => null,
});

export interface FmcLoginFieldView {
  field: FmcLoginField;
  label: string;
  type: 'email' | 'text';
  autocomplete: 'username';
  recoveryIntro: string;
  recoverySent: string;
}

export function fmcLoginFieldView(field: string, texts: FmcAuthTexts): FmcLoginFieldView {
  // A newer backend may send an unknown field: a text input always works, an email one does not
  if (field === 'email') {
    return {
      field: 'email',
      label: texts.loginEmailLabel,
      type: 'email',
      autocomplete: 'username',
      recoveryIntro: texts.recoveryEmailIntro,
      recoverySent: texts.recoveryEmailSent,
    };
  }
  return {
    field: 'username',
    label: texts.loginUsernameLabel,
    type: 'text',
    autocomplete: 'username',
    recoveryIntro: texts.recoveryUsernameIntro,
    recoverySent: texts.recoveryUsernameSent,
  };
}

/** One read of `config/` per app, shared by concurrent pages; a failure is not remembered. */
@Injectable({ providedIn: 'root' })
class LoginFieldStore {
  private readonly api = inject(FmcAuthApi);
  private confirmed: string | null = null;
  private pending: Promise<string> | null = null;

  read(): Promise<string> {
    if (this.confirmed !== null) return Promise.resolve(this.confirmed);
    this.pending ??= this.fetch();
    return this.pending;
  }

  private async fetch(): Promise<string> {
    try {
      const config: Partial<FmcAuthConfig> | null = await firstValueFrom(this.api.config());
      const field = config?.login_field;
      // A 200 that is not the configuration (old backend, index.html) counts as a failure, not remembered
      if (typeof field !== 'string' || !field) return 'email';
      this.confirmed = field;
      return field;
    } catch {
      return 'email';
    } finally {
      this.pending = null;
    }
  }
}

/** Call in an injection context: `null` until the field arrives; `'email'` if the read fails. */
export function fmcLoginField(): Signal<FmcLoginFieldView | null> {
  const texts = inject(FMC_AUTH_TEXTS);
  const given = inject(FMC_LOGIN_FIELD);
  if (given) return signal(fmcLoginFieldView(given, texts)).asReadonly();

  const view = signal<FmcLoginFieldView | null>(null);
  void inject(LoginFieldStore)
    .read()
    .then((field) => view.set(fmcLoginFieldView(field, texts)));
  return view.asReadonly();
}
