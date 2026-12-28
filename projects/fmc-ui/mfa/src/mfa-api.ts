import { HttpClient, type HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { defer, Observable } from 'rxjs';
import { FMC_API_BASE, fmcApiUrl, fmcPathSegment } from '@fmc/ui/http';

/**
 * Chiamate alle API della doppia chiave di fmc-django (AU02, AU03), con URL relativi come tutte
 * le API dei progetti FMC (A14), preceduti da `FMC_API_BASE` se il progetto lo dà. Il ticket arriva dalla risposta del login quando serve un
 * secondo passo (`mfa_required`) o la prima configurazione (`setup_required`): vale 3 minuti,
 * una volta sola e per pochi errori. Senza ticket le chiamate valgono per l'utente collegato, e
 * quelle che aggiungono, tolgono o rifanno qualcosa vogliono la sua password (`currentPassword`,
 * fmc-django 0.9.0): con il ticket non si manda, è appena stata data al login.
 */

export type FmcMfaMethod = 'totp' | 'passkey';

/** Risposta del login quando la password è giusta ma serve un secondo passo. */
export interface FmcMfaLoginStep {
  mfa_required: true;
  setup_required: boolean;
  methods: FmcMfaMethod[];
  ticket: string;
}

export interface FmcMfaPasskey {
  id: number;
  name: string;
  created_at: string;
  last_used_at: string | null;
}

export interface FmcMfaStatus {
  required: boolean;
  allowed: FmcMfaMethod[];
  registered: FmcMfaMethod[];
  passkeys: FmcMfaPasskey[];
  backup_codes_left: number;
  /** What is saved whatever the switches and the group say; a 0.8.x backend does not send it. */
  stored?: { totp: boolean; passkeys: number };
}

export interface FmcTotpSetup {
  secret: string;
  uri: string;
}

/** Dopo un metodo nuovo: i codici di riserva, solo la prima volta (poi lista vuota). */
export interface FmcBackupCodes {
  backup_codes: string[];
}

/** Opzioni WebAuthn in JSON, come le prepara il backend (base64url). */
export type FmcWebAuthnOptions = Record<string, unknown>;
/** Credenziale WebAuthn in JSON (`PublicKeyCredential.toJSON()`). */
export type FmcWebAuthnCredential = Record<string, unknown>;

@Injectable({ providedIn: 'root' })
export class FmcMfaApi {
  private readonly http = inject(HttpClient);
  private readonly base = fmcApiUrl(inject(FMC_API_BASE), 'api/auth/mfa/');

  status(): Observable<FmcMfaStatus> {
    return this.http.get<FmcMfaStatus>(this.base);
  }

  // `context`: of the sign-in pages, so that the site's interceptor leaves the error to them

  /** Secondo passo del login: apre la sessione (204) o risponde 400 con `detail`. */
  verify(
    ticket: string,
    method: FmcMfaMethod | 'backup',
    proof: { code?: string; credential?: FmcWebAuthnCredential },
    context?: HttpContext,
  ): Observable<void> {
    return this.http.post<void>(`${this.base}verify/`, { ticket, method, ...proof }, { context });
  }

  passkeyLoginOptions(ticket: string, context?: HttpContext): Observable<FmcWebAuthnOptions> {
    return this.http.post<FmcWebAuthnOptions>(
      `${this.base}passkey/login-options/`,
      { ticket },
      { context },
    );
  }

  totpSetup(
    ticket?: string | null,
    context?: HttpContext,
    currentPassword?: string,
  ): Observable<FmcTotpSetup> {
    return this.http.post<FmcTotpSetup>(
      `${this.base}totp/setup/`,
      withProof(ticket, currentPassword),
      { context },
    );
  }

  totpConfirm(
    code: string,
    ticket?: string | null,
    context?: HttpContext,
  ): Observable<FmcBackupCodes> {
    return this.http.post<FmcBackupCodes>(
      `${this.base}totp/confirm/`,
      withTicket({ code }, ticket),
      { context },
    );
  }

  passkeyRegisterOptions(
    ticket?: string | null,
    context?: HttpContext,
    currentPassword?: string,
  ): Observable<FmcWebAuthnOptions> {
    return this.http.post<FmcWebAuthnOptions>(
      `${this.base}passkey/register-options/`,
      withProof(ticket, currentPassword),
      { context },
    );
  }

  passkeyRegister(
    credential: FmcWebAuthnCredential,
    name: string,
    ticket?: string | null,
    context?: HttpContext,
  ): Observable<FmcBackupCodes> {
    return this.http.post<FmcBackupCodes>(
      `${this.base}passkey/register/`,
      withTicket({ credential, name }, ticket),
      { context },
    );
  }

  newBackupCodes(currentPassword?: string): Observable<FmcBackupCodes> {
    return this.http.post<FmcBackupCodes>(
      `${this.base}backup-codes/`,
      withProof(null, currentPassword),
    );
  }

  removeTotp(currentPassword?: string): Observable<void> {
    return this.http.delete<void>(`${this.base}totp/`, {
      body: bodyOfRemoval(currentPassword),
    });
  }

  removePasskey(id: number, currentPassword?: string): Observable<void> {
    // `defer`: a refused segment comes as an error of the Observable, and nothing is sent
    return defer(() =>
      this.http.delete<void>(`${this.base}passkeys/${fmcPathSegment(id)}/`, {
        body: bodyOfRemoval(currentPassword),
      }),
    );
  }
}

function withTicket<T extends object>(body: T, ticket?: string | null): T & { ticket?: string } {
  return ticket ? { ...body, ticket } : body;
}

// The ticket or, signed in, the password of the user: never both
function withProof(ticket?: string | null, currentPassword?: string): object {
  if (ticket) return { ticket };
  return currentPassword ? { current_password: currentPassword } : {};
}

function bodyOfRemoval(currentPassword?: string): object | undefined {
  return currentPassword ? { current_password: currentPassword } : undefined;
}

/** Il login ha chiesto un secondo passo o la prima configurazione. */
export function isFmcMfaLoginStep(value: unknown): value is FmcMfaLoginStep {
  return !!value && typeof value === 'object' && (value as FmcMfaLoginStep).mfa_required === true;
}

/** `detail` di un rifiuto di DRF, se c'è; mai di uno stato 0 o 5xx, il cui corpo non va a schermo. */
export function fmcApiDetail(error: unknown): string | null {
  const { status, error: body } = (error ?? {}) as { status?: unknown; error?: unknown };
  if (typeof status === 'number' && (status === 0 || status >= 500)) return null;
  const detail = (body as { detail?: unknown } | null)?.detail;
  return typeof detail === 'string' ? detail : null;
}
