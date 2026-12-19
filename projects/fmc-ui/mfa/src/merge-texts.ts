import { FMC_MFA_TEXTS, type FmcMfaTexts } from '@fmc/ui/texts';

/**
 * Unisce i testi parziali passati a un componente a quelli di base: il token `FMC_MFA_TEXTS_TOKEN`
 * dentro i componenti, il default in inglese per chi la chiama da fuori senza il secondo parametro.
 */
export function fmcMfaTexts(
  partial: Partial<FmcMfaTexts> | null | undefined,
  base: FmcMfaTexts = FMC_MFA_TEXTS,
): FmcMfaTexts {
  return { ...base, ...(partial ?? {}) };
}
