import { inject, Injectable, InjectionToken, signal, type Signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { FMC_AUTH_TEXTS, type FmcAuthTexts } from '@fmc/ui/texts';
import { FmcAuthApi, type FmcAuthConfig, type FmcLoginField } from './auth-api';

/** Il progetto che già conosce il campo di accesso lo fornisce qui: nessuna richiesta a `config/`. */
export const FMC_LOGIN_FIELD = new InjectionToken<FmcLoginField | null>('FMC_LOGIN_FIELD', {
  factory: () => null,
});

/** Come si disegna il campo di accesso e i testi del recupero, per l'email o il nome utente. */
export interface FmcLoginFieldView {
  field: FmcLoginField;
  label: string;
  type: 'email' | 'text';
  autocomplete: 'username';
  recoveryIntro: string;
  recoverySent: string;
}

/** Funzione pura: un campo sconosciuto vale come nome utente. */
export function fmcLoginFieldView(field: string, texts: FmcAuthTexts): FmcLoginFieldView {
  // Un backend più nuovo del pacchetto: il campo di testo funziona sempre, quello email no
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

/**
 * Una sola lettura di `config/` per applicazione (sta nell'iniettore radice): più pagine che la
 * chiedono insieme condividono la stessa richiesta. Un errore non si ricorda, così la chiamata
 * dopo ci riprova.
 */
@Injectable({ providedIn: 'root' })
class LoginFieldStore {
  private readonly api = inject(FmcAuthApi);
  private confirmed: string | null = null;
  private pending: Promise<string> | null = null;

  /** Il campo letto dal server; se la richiesta fallisce `email`, senza ricordarlo. */
  read(): Promise<string> {
    if (this.confirmed !== null) return Promise.resolve(this.confirmed);
    this.pending ??= this.fetch();
    return this.pending;
  }

  private async fetch(): Promise<string> {
    try {
      const config: Partial<FmcAuthConfig> | null = await firstValueFrom(this.api.config());
      const field = config?.login_field;
      // Un 200 che non è la configurazione (backend più vecchio, l'index.html dell'app): come un
      // errore, o resterebbe il nome utente per tutta la vita della pagina
      if (typeof field !== 'string' || !field) return 'email';
      this.confirmed = field;
      return field;
    } catch {
      // Senza risposta la pagina deve restare usabile: l'email è il default del backend
      return 'email';
    } finally {
      this.pending = null;
    }
  }
}

/**
 * Da chiamare in un contesto di iniezione. Con `FMC_LOGIN_FIELD` subito; altrimenti legge
 * `config/` una volta sola per tutta l'app, `null` finché non arriva; se fallisce vale `'email'`
 * e una chiamata successiva ci riprova.
 */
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
