import { FMC_MFA_TEXTS, type FmcMfaTexts } from '@fmc/ui/texts';

/** Merges partial texts over `base`: the token inside components, the English default outside them. */
export function fmcMfaTexts(
  partial: Partial<FmcMfaTexts> | null | undefined,
  base: FmcMfaTexts = FMC_MFA_TEXTS,
): FmcMfaTexts {
  return { ...base, ...(partial ?? {}) };
}
