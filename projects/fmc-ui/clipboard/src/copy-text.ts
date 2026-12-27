/**
 * Puts a text on the clipboard. `false` when the browser refuses or has no clipboard (an insecure
 * page): the text stays on screen to be copied by hand. Never rejects, never logs the text.
 */
export async function fmcCopyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
