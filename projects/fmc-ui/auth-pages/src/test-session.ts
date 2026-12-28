import { HttpClient, HttpContext, HttpContextToken } from '@angular/common/http';
import { inject, type Provider, signal } from '@angular/core';
import { of, tap } from 'rxjs';
import {
  FMC_AUTH_SESSION,
  type FmcAuthSession,
  type FmcAuthSessionUser,
} from '@fmc/ui/auth-session';

// Specs only: a session as a site writes it, reading its profile from `me/`
export const ME = 'api/auth/users/me/';
export const MARK = new HttpContextToken<boolean>(() => false);
export const marked = () => new HttpContext().set(MARK, true);
export const SESSION_MARK = new HttpContextToken<boolean>(() => false);
export const sessionMarked = () => new HttpContext().set(SESSION_MARK, true);

export function sessionProvider(override: Partial<FmcAuthSession> = {}): Provider {
  return {
    provide: FMC_AUTH_SESSION,
    useFactory: (): FmcAuthSession => {
      const http = inject(HttpClient);
      const user = signal<FmcAuthSessionUser | null>(null);
      return {
        user,
        load: (context) =>
          http.get<FmcAuthSessionUser>(ME, { context }).pipe(tap((profile) => user.set(profile))),
        clear: () => user.set(null),
        signOut: () => of(undefined),
        ...override,
      };
    },
  };
}

export function setCookie(value: string | null): void {
  document.cookie = value
    ? `XSRF-TOKEN=${value}`
    : 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
}

export function typeIn(page: HTMLElement, selector: string, value: string): void {
  const input = page.querySelector<HTMLInputElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
}
