import { inject, signal, type Signal } from '@angular/core';
import { FMC_LOGIN_FIELD, type FmcLoginField } from '@fmc/ui/auth-session';
import { FMC_AUTH_TEXTS, type FmcAuthTexts } from '@fmc/ui/texts';
import { AuthConfigStore } from './auth-config';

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

/** Call in an injection context: `null` until the field arrives; `'email'` if the read fails. */
export function fmcLoginField(): Signal<FmcLoginFieldView | null> {
  const texts = inject(FMC_AUTH_TEXTS);
  const given = inject(FMC_LOGIN_FIELD);
  if (given) return signal(fmcLoginFieldView(given, texts)).asReadonly();

  const view = signal<FmcLoginFieldView | null>(null);
  void inject(AuthConfigStore)
    .read()
    .then((config) => view.set(fmcLoginFieldView(config?.login_field ?? 'email', texts)));
  return view.asReadonly();
}
