/**
 * Cambio obbligato della password (AU08): il backend risponde 403 con questo `code` a ogni API
 * finché l'utente non ha scelto la sua password, e il profilo porta `password_change_required`.
 */
export const FMC_PASSWORD_CHANGE_REQUIRED = 'password_change_required';

/** La risposta è il 403 del cambio obbligato. Non lancia mai, qualunque sia il valore. */
export function isFmcPasswordChangeRequired(error: unknown): boolean {
  try {
    if (!error || typeof error !== 'object') return false;
    const { status, error: body } = error as { status?: unknown; error?: unknown };
    // Solo il 403: un 401 vuol dire «non collegato», e il cambio esiste solo a sessione aperta
    if (status !== 403) return false;
    // Il codice va letto nel corpo JSON; un testo o un Blob che lo nomina non conta
    return (
      !!body &&
      typeof body === 'object' &&
      (body as { code?: unknown }).code === FMC_PASSWORD_CHANGE_REQUIRED
    );
  } catch {
    // Un oggetto con letture che lanciano non è la risposta del server
    return false;
  }
}

/** Il profilo dice che la password va cambiata: solo `password_change_required === true`. */
export function fmcMustChangePassword(profile: unknown): boolean {
  try {
    return (
      !!profile &&
      typeof profile === 'object' &&
      (profile as { password_change_required?: unknown }).password_change_required === true
    );
  } catch {
    return false;
  }
}
