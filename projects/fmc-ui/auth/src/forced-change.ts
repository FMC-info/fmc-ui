/** `code` of the 403 the backend sends on every API until the password is changed (AU08). */
export const FMC_PASSWORD_CHANGE_REQUIRED = 'password_change_required';

/** True for the forced-change 403; never throws. */
export function isFmcPasswordChangeRequired(error: unknown): boolean {
  try {
    if (!error || typeof error !== 'object') return false;
    const { status, error: body } = error as { status?: unknown; error?: unknown };
    // A 401 means signed out, where no forced change exists
    if (status !== 403) return false;
    return (
      !!body &&
      typeof body === 'object' &&
      (body as { code?: unknown }).code === FMC_PASSWORD_CHANGE_REQUIRED
    );
  } catch {
    return false;
  }
}

/** Only the boolean `true` counts. */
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
