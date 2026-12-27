import type { HttpContext } from '@angular/common/http';
import { computed, inject, signal, type Signal } from '@angular/core';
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

export interface FmcLoginFieldState {
  /** `null` while the field is being read and after a failed read. */
  readonly view: Signal<FmcLoginFieldView | null>;
  readonly failed: Signal<boolean>;
  /** Reads again after a failure; otherwise does nothing. */
  retry(): void;
}

/**
 * Call in an injection context. Unlike `fmcLoginField()` it guesses nothing when the read fails:
 * for a form that signs in, where the wrong field locks the user out.
 */
export function fmcLoginFieldState(context?: () => HttpContext): FmcLoginFieldState {
  const texts = inject(FMC_AUTH_TEXTS);
  const given = inject(FMC_LOGIN_FIELD);
  const view = signal(given ? fmcLoginFieldView(given, texts) : null);
  const failed = signal(false);
  const store = given ? null : inject(AuthConfigStore);
  const read = (): void => {
    void store?.read(context?.()).then((config) => {
      if (config) view.set(fmcLoginFieldView(config.login_field, texts));
      else failed.set(true);
    });
  };
  read();
  return {
    view: view.asReadonly(),
    failed: failed.asReadonly(),
    retry: () => {
      if (!failed()) return;
      failed.set(false);
      read();
    },
  };
}

/** Call in an injection context: `null` until the field arrives; `'email'` if the read fails. */
export function fmcLoginField(): Signal<FmcLoginFieldView | null> {
  const texts = inject(FMC_AUTH_TEXTS);
  const state = fmcLoginFieldState();
  return computed(() => (state.failed() ? fmcLoginFieldView('email', texts) : state.view()));
}
