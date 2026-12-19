import { HttpClient, type HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { type Observable } from 'rxjs';
import { FMC_API_BASE, fmcApiUrl } from '@fmc/ui/http';

/** Campo con cui si accede: l'email o il nome utente. */
export type FmcLoginField = 'email' | 'username';

/** Risposta pubblica di `api/auth/config/`. Un valore sconosciuto vale come nome utente. */
export interface FmcAuthConfig {
  login_field: string;
}

/**
 * Chiamate alle API di accesso di fmc-django (AU08): configurazione pubblica e cambio della
 * password. Gli indirizzi sono relativi (A14), preceduti da `FMC_API_BASE` solo se il progetto lo
 * dà, e senza `withCredentials`: la sessione viaggia sullo stesso sito. Il `HttpContext` del
 * progetto passa com'è, così i suoi interceptor riconoscono queste richieste (per esempio per
 * non rimandare all'accesso un 401 della password sbagliata).
 */
@Injectable({ providedIn: 'root' })
export class FmcAuthApi {
  private readonly http = inject(HttpClient);
  private readonly base = fmcApiUrl(inject(FMC_API_BASE), 'api/auth/');

  config(context?: HttpContext): Observable<FmcAuthConfig> {
    return this.http.get<FmcAuthConfig>(`${this.base}config/`, { context });
  }

  /** 204 e la sessione si chiude; 400 con `current_password` o `new_password`; 429 possibile. */
  setPassword(current: string, next: string, context?: HttpContext): Observable<void> {
    // Le password vanno come sono scritte, spazi compresi: il server le confronta così
    return this.http.post<void>(
      `${this.base}users/set_password/`,
      { current_password: current, new_password: next },
      { context },
    );
  }
}
