import {
  HttpClient,
  type HttpContext,
  HttpErrorResponse,
  HttpXsrfTokenExtractor,
} from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import {
  catchError,
  finalize,
  map,
  type Observable,
  of,
  shareReplay,
  switchMap,
  throwError,
} from 'rxjs';
import { FMC_API_BASE, fmcApiUrl } from '@fmc/ui/http';
// Types only: a value from @fmc/ui/mfa would bring its components into the initial bundle
import type { FmcMfaLoginStep } from '@fmc/ui/mfa';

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

/** The value of the login field, under its name: `{ username }` or `{ email }`. */
export type FmcLoginName = Partial<Record<FmcLoginField, string>>;

export type FmcLoginCredentials = FmcLoginName & { password: string };

/** `null`: the session is open. Otherwise the second step or the mandatory setup, with its ticket. */
export type FmcLoginAnswer = FmcMfaLoginStep | null;

/** Django's 403 for a missing or expired CSRF token: not a permission error. */
export function isFmcCsrfFailure(error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse) || error.status !== 403) return false;
  const detail: unknown = (error.error as { detail?: unknown } | null)?.detail;
  return typeof detail === 'string' && detail.startsWith('CSRF Failed');
}

/** Auth API calls (AU08); the project's HttpContext passes through so its interceptors recognise them. */
@Injectable({ providedIn: 'root' })
export class FmcAuthApi {
  private readonly http = inject(HttpClient);
  private readonly xsrf = inject(HttpXsrfTokenExtractor, { optional: true });
  private readonly base = fmcApiUrl(inject(FMC_API_BASE), 'api/auth/');
  private csrf$: Observable<void> | null = null;

  config(context?: HttpContext): Observable<FmcAuthConfig> {
    return this.http.get<FmcAuthConfig>(`${this.base}config/`, { context });
  }

  /** Sets the CSRF cookie; calls made together share one request. */
  csrf(context?: HttpContext): Observable<void> {
    this.csrf$ ??= this.http.get<void>(`${this.base}csrf/`, { context }).pipe(
      finalize(() => (this.csrf$ = null)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.csrf$;
  }

  login(credentials: FmcLoginCredentials, context?: HttpContext): Observable<FmcLoginAnswer> {
    return this.withCookie(context, () =>
      this.http.post<unknown>(`${this.base}login/`, credentials, { context }),
    ).pipe(map((answer) => (isStep(answer) ? answer : null)));
  }

  /** A session already closed (401, 403) counts as signed out; other errors reach the caller. */
  logout(context?: HttpContext): Observable<void> {
    return this.withCookie(context, () =>
      this.http.post<void>(`${this.base}logout/`, {}, { context }),
    ).pipe(
      map(() => undefined),
      catchError((error: unknown) =>
        isAlreadyClosed(error) ? of(undefined) : throwError(() => error),
      ),
    );
  }

  /** Asks for the reset link: the backend answers 204 even for an unknown account. */
  requestReset(name: FmcLoginName, context?: HttpContext): Observable<void> {
    return this.retryingCsrf(context, () =>
      this.http.post<void>(`${this.base}users/reset_password/`, name, { context }),
    );
  }

  /** AU05: uid and token travel in the body; 400 names `token`, `uid` or `new_password`. */
  confirmReset(
    uid: string,
    token: string,
    newPassword: string,
    context?: HttpContext,
  ): Observable<void> {
    return this.retryingCsrf(context, () =>
      this.http.post<void>(
        `${this.base}users/reset_password_confirm/`,
        { uid, token, new_password: newPassword },
        { context },
      ),
    );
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

  // Asks for the cookie only when the browser has none yet
  private withCookie<T>(
    context: HttpContext | undefined,
    request: () => Observable<T>,
  ): Observable<T> {
    const cookie$ = this.xsrf?.getToken() ? of(undefined) : this.csrf(context);
    return cookie$.pipe(switchMap(() => this.retryingCsrf(context, request)));
  }

  // A stale cookie: its 403 asks for a new one and the request repeats once
  private retryingCsrf<T>(
    context: HttpContext | undefined,
    request: () => Observable<T>,
  ): Observable<T> {
    return request().pipe(
      catchError((error: unknown) =>
        isFmcCsrfFailure(error)
          ? this.csrf(context).pipe(switchMap(() => request()))
          : throwError(() => error),
      ),
    );
  }
}

function isAlreadyClosed(error: unknown): boolean {
  return (
    error instanceof HttpErrorResponse &&
    (error.status === 401 || error.status === 403) &&
    !isFmcCsrfFailure(error)
  );
}

function isStep(answer: unknown): answer is FmcMfaLoginStep {
  return (
    !!answer && typeof answer === 'object' && (answer as FmcMfaLoginStep).mfa_required === true
  );
}
