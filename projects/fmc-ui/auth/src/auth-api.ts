import { HttpClient, type HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { type Observable } from 'rxjs';
import { FMC_API_BASE, fmcApiUrl } from '@fmc/ui/http';

/** Field used to sign in. */
export type FmcLoginField = 'email' | 'username';

/** One entry of `password_rules` (fmc-django 0.9.0): an active validator of the backend. */
export interface FmcServerPasswordRule {
  /** `similarity`, `minlength`, `common`, `numeric`, `uppercase`, `lowercase`, `digit`, `special` or `text`. */
  rule: string;
  /** The minimum; for the composition rules only when it is not one. */
  value?: number;
  /** Help text of the validator, in the language of the request. */
  text: string;
}

/** Public answer of `api/auth/config/`; an unknown value counts as username. */
export interface FmcAuthConfig {
  login_field: string;
  /** Not sent by a backend before fmc-django 0.9.0. */
  password_rules?: readonly FmcServerPasswordRule[];
}

/** Auth API calls (AU08); the project's HttpContext passes through so its interceptors recognise them. */
@Injectable({ providedIn: 'root' })
export class FmcAuthApi {
  private readonly http = inject(HttpClient);
  private readonly base = fmcApiUrl(inject(FMC_API_BASE), 'api/auth/');

  config(context?: HttpContext): Observable<FmcAuthConfig> {
    return this.http.get<FmcAuthConfig>(`${this.base}config/`, { context });
  }

  /** 204 closes the session; 400 names `current_password` or `new_password`. */
  setPassword(current: string, next: string, context?: HttpContext): Observable<void> {
    // Passwords are sent untrimmed: the server compares them as typed
    return this.http.post<void>(
      `${this.base}users/set_password/`,
      { current_password: current, new_password: next },
      { context },
    );
  }
}
