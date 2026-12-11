// Scaricamento di un file ricevuto dall'API (PDF, report) o creato nel browser (codici di riserva).
// Il link sta nella pagina mentre si clicca, perché alcuni browser (Firefox) non scaricano da un
// link staccato. L'indirizzo del Blob si libera dopo un po', come fa FileSaver.js: liberato subito,
// alcuni browser interrompono lo scaricamento di un file grande.

/** Milliseconds before the address of the Blob is freed (40 s, as FileSaver.js). */
export const DOWNLOAD_BLOB_REVOKE_MS = 40_000;

/** Downloads `blob` with the name `fileName`. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.hidden = true;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_BLOB_REVOKE_MS);
}
