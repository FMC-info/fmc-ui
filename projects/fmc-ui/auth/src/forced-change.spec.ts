import { HttpErrorResponse } from '@angular/common/http';
import {
  FMC_PASSWORD_CHANGE_REQUIRED,
  fmcMustChangePassword,
  isFmcPasswordChangeRequired,
} from './forced-change';

function failure(status: number, error: unknown): HttpErrorResponse {
  return new HttpErrorResponse({ status, error });
}

describe('FMC_PASSWORD_CHANGE_REQUIRED', () => {
  it('is the code that fmc-django sends', () => {
    expect(FMC_PASSWORD_CHANGE_REQUIRED).toBe('password_change_required');
  });
});

describe('isFmcPasswordChangeRequired', () => {
  it('recognises the 403 with the code of the forced change', () => {
    expect(
      isFmcPasswordChangeRequired(
        failure(403, { detail: 'Change your password.', code: 'password_change_required' }),
      ),
    ).toBe(true);
  });

  it('accepts an object with the same shape as the error response', () => {
    expect(
      isFmcPasswordChangeRequired({ status: 403, error: { code: 'password_change_required' } }),
    ).toBe(true);
  });

  it('is false for another status, even with the same code', () => {
    // Un 401 vuol dire «non collegato»: il cambio obbligato esiste solo a sessione aperta
    expect(isFmcPasswordChangeRequired(failure(401, { code: 'password_change_required' }))).toBe(
      false,
    );
    expect(isFmcPasswordChangeRequired(failure(400, { code: 'password_change_required' }))).toBe(
      false,
    );
  });

  it('is false for a 403 with another code or none', () => {
    expect(isFmcPasswordChangeRequired(failure(403, { detail: 'Forbidden.' }))).toBe(false);
    expect(isFmcPasswordChangeRequired(failure(403, { code: 'permission_denied' }))).toBe(false);
  });

  it('is false when the body is text, a Blob or empty, even if the text names the code', () => {
    expect(isFmcPasswordChangeRequired(failure(403, 'password_change_required'))).toBe(false);
    expect(isFmcPasswordChangeRequired(failure(403, new Blob(['password_change_required'])))).toBe(
      false,
    );
    expect(isFmcPasswordChangeRequired(failure(403, null))).toBe(false);
    expect(isFmcPasswordChangeRequired({ status: 403 })).toBe(false);
  });

  it('is false for any other value and never throws', () => {
    for (const value of [null, undefined, 'password_change_required', 403, true, [], {}]) {
      expect(isFmcPasswordChangeRequired(value)).toBe(false);
    }
    const hostile = {
      get status(): number {
        throw new Error('boom');
      },
    };
    expect(isFmcPasswordChangeRequired(hostile)).toBe(false);
    const hostileBody = {
      status: 403,
      get error(): unknown {
        throw new Error('boom');
      },
    };
    expect(isFmcPasswordChangeRequired(hostileBody)).toBe(false);
  });
});

describe('fmcMustChangePassword', () => {
  it('is true only when the profile says password_change_required is true', () => {
    expect(fmcMustChangePassword({ id: 1, password_change_required: true })).toBe(true);
  });

  it('is false for false, a missing flag and a profile that is not an object', () => {
    expect(fmcMustChangePassword({ password_change_required: false })).toBe(false);
    expect(fmcMustChangePassword({ id: 1 })).toBe(false);
    expect(fmcMustChangePassword(null)).toBe(false);
    expect(fmcMustChangePassword(undefined)).toBe(false);
    expect(fmcMustChangePassword('password_change_required')).toBe(false);
  });

  it('does not treat other truthy values as true', () => {
    // Solo il booleano `true` manda alla pagina del cambio: «true» come testo o `1` no
    for (const flag of ['true', 'yes', 1, {}, []]) {
      expect(fmcMustChangePassword({ password_change_required: flag })).toBe(false);
    }
  });
});
