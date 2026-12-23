// Internal: what the toast and the message share

export type FmcToastSeverity = 'success' | 'info' | 'warn' | 'error';

export const FMC_SEVERITY_ICONS: Record<FmcToastSeverity, string> = {
  success: 'bi-check-circle',
  info: 'bi-info-circle',
  warn: 'bi-exclamation-triangle',
  error: 'bi-x-circle',
};
