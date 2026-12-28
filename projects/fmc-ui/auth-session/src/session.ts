import type { HttpContext } from '@angular/common/http';
import { InjectionToken, type Signal } from '@angular/core';
import type { Observable } from 'rxjs';

/** What the pages read of the profile of the project. */
export interface FmcAuthSessionUser {
  readonly password_change_required?: boolean;
}

/** The session of the site, as the pages of `@fmc/ui/auth-pages` use it. */
export interface FmcAuthSession {
  /** The signed in user, `null` without one. */
  readonly user: Signal<FmcAuthSessionUser | null>;
  /** Signed in: reads the profile of the session just opened and keeps it in `user`. */
  load(context?: HttpContext): Observable<FmcAuthSessionUser>;
  /** The server has closed the session: forgets the user, without a request. */
  clear(): void;
  /** «Sign out»: closes the session on the server and leaves for the sign-in page. */
  signOut(context?: HttpContext): Observable<unknown>;
}

export const FMC_AUTH_SESSION = new InjectionToken<FmcAuthSession>('FMC_AUTH_SESSION');
