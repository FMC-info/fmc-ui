import { CloseGuard, ClosePolicy, CloseTrigger, decideClose } from './close-guard';

// Regole di U05 senza DOM: quando una finestra si chiude, quando chiede, quando ignora.
describe('decideClose', () => {
  const policy = (over: Partial<ClosePolicy> = {}): ClosePolicy => ({
    closable: true,
    closeOnBackdrop: true,
    dirty: false,
    ...over,
  });
  const triggers: CloseTrigger[] = ['escape', 'close-button', 'backdrop', 'cancel-button'];

  it('closes at once on every trigger when nothing would be lost', () => {
    for (const t of triggers) expect(decideClose(t, policy())).toBe('close');
  });

  it('asks on Esc, the X and «Annulla» when there are unsaved changes', () => {
    for (const t of ['escape', 'close-button', 'cancel-button'] as const) {
      expect(decideClose(t, policy({ dirty: true, closeOnBackdrop: false }))).toBe('confirm');
    }
  });

  it('ignores a click outside when the window does not allow it, even with changes', () => {
    expect(decideClose('backdrop', policy({ closeOnBackdrop: false }))).toBe('ignore');
    expect(decideClose('backdrop', policy({ closeOnBackdrop: false, dirty: true }))).toBe('ignore');
  });

  it('asks on a click outside with changes when the window allows that click', () => {
    expect(decideClose('backdrop', policy({ dirty: true }))).toBe('confirm');
  });

  it('ignores every trigger while the window is busy', () => {
    for (const t of triggers) {
      expect(decideClose(t, policy({ closable: false }))).toBe('ignore');
      expect(decideClose(t, policy({ closable: false, dirty: true }))).toBe('ignore');
    }
  });
});

describe('CloseGuard', () => {
  const clean: ClosePolicy = { closable: true, closeOnBackdrop: false, dirty: false };
  const dirty: ClosePolicy = { ...clean, dirty: true };

  it('says to close at once without asking when the form is clean', () => {
    const guard = new CloseGuard();
    expect(guard.request('escape', clean)).toBe(true);
    expect(guard.request('cancel-button', clean)).toBe(true);
    expect(guard.asking()).toBe(false);
  });

  it('opens the question instead of closing when the form has changes', () => {
    const guard = new CloseGuard();
    expect(guard.request('cancel-button', dirty)).toBe(false);
    expect(guard.asking()).toBe(true);
  });

  it('does nothing on a second request while the question is open', () => {
    const guard = new CloseGuard();
    guard.request('escape', dirty);
    expect(guard.request('close-button', dirty)).toBe(false);
    expect(guard.request('escape', clean)).toBe(false);
    expect(guard.asking()).toBe(true);
  });

  it('closes the question on «Continua a modificare» and asks again next time', () => {
    const guard = new CloseGuard();
    guard.request('escape', dirty);
    guard.keep();
    expect(guard.asking()).toBe(false);
    expect(guard.request('escape', dirty)).toBe(false);
    expect(guard.asking()).toBe(true);
  });

  it('closes the question on «Chiudi senza salvare»', () => {
    const guard = new CloseGuard();
    guard.request('close-button', dirty);
    guard.discard();
    expect(guard.asking()).toBe(false);
  });

  it('ignores a click outside and never asks for it on a form window', () => {
    const guard = new CloseGuard();
    expect(guard.request('backdrop', dirty)).toBe(false);
    expect(guard.asking()).toBe(false);
  });
});
