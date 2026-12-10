/**
 * jsdom ha `<dialog>` e il suo attributo `open`, ma non `showModal()` né `close()`: senza,
 * le finestre di `@fmc/ui/dialog` non si aprono nei test. Lo stub copre solo questi due metodi
 * e nient'altro (niente trappola del focus, niente `cancel`): il comportamento che conta per
 * U05 (chiudere, chiedere, ignorare) sta in `close-guard.ts` e si prova senza DOM.
 * Si chiama una volta nel file di setup dei test; se un giorno jsdom li avrà, non fa niente.
 */
export function stubNativeDialog(): void {
  const proto = HTMLDialogElement.prototype as Partial<HTMLDialogElement>;
  proto.showModal ??= function (this: HTMLDialogElement): void {
    this.setAttribute('open', '');
  };
  proto.close ??= function (this: HTMLDialogElement, returnValue?: string): void {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    if (returnValue !== undefined) this.returnValue = returnValue;
    this.dispatchEvent(new Event('close'));
  };
}
