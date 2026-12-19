/** Mette i valori al posto dei segnaposto `{chiave}` di un testo. */
export function fmcReorderFormat(
  template: string,
  values: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}
