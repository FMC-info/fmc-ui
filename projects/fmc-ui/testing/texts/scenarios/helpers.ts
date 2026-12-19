/*
 * Piccoli aiuti per pilotare i componenti dagli scenari, come fanno gli spec di ogni componente.
 * Quando un elemento che serve non c'è, falliscono con il suo selettore: lo scenario si ferma e
 * il rapporto lo dice, invece di saltare uno stato in silenzio.
 */

/** L'elemento che corrisponde al selettore, o un errore. */
export function must<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`element not found: ${selector}`);
  return element;
}

/** Tutti gli elementi che corrispondono al selettore; almeno uno, o un errore. */
export function mustAll<T extends Element = HTMLElement>(root: ParentNode, selector: string): T[] {
  const elements = Array.from(root.querySelectorAll<T>(selector));
  if (!elements.length) throw new Error(`no element found: ${selector}`);
  return elements;
}

/** L'utente scrive nel campo. */
export function typeInto(input: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/** L'utente sceglie una voce di una select. */
export function choose(select: HTMLSelectElement, value: string): void {
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

/** Il browser dice che il campo ha un valore scritto a metà (jsdom non conosce `badInput`). */
export function halfWritten(input: HTMLInputElement): void {
  Object.defineProperty(input, 'validity', { value: { badInput: true }, configurable: true });
  input.dispatchEvent(new Event('blur'));
}

/** L'utente sceglie dei file in un campo `type=file`. */
export function chooseFiles(input: HTMLInputElement, ...files: File[]): void {
  Object.defineProperty(input, 'files', { value: files, configurable: true });
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

/**
 * Cattura il nome dei file che il componente fa scaricare (`downloadBlob` crea un `<a download>` e
 * lo clicca): il nome è un testo del pacchetto come gli altri. Chiamare `restore()` alla fine.
 */
export function captureDownloads(): { names: string[]; restore: () => void } {
  const names: string[] = [];
  const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  URL.createObjectURL = () => 'blob:download';
  URL.revokeObjectURL = () => undefined;
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    names.push(this.download);
  });
  return {
    names,
    restore: () => {
      click.mockRestore();
      URL.createObjectURL = original.create;
      URL.revokeObjectURL = original.revoke;
    },
  };
}

export function press(target: Element, key: string): void {
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}
