import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FmcToast, FmcToastService } from './toast';

// Servizio: stessa chiamata di MessageService di PrimeNG, scadenza dei messaggi
describe('FmcToastService', () => {
  let service: FmcToastService;

  beforeEach(() => {
    vi.useFakeTimers();
    service = TestBed.inject(FmcToastService);
  });
  afterEach(() => vi.useRealTimers());

  it('keeps the messages in order with their own ids', () => {
    service.add({ severity: 'success', summary: 'Salvato.' });
    service.add({ severity: 'error', summary: 'Errore.', detail: 'Riprova.' });
    const list = service.messages();
    expect(list.map((m) => m.summary)).toEqual(['Salvato.', 'Errore.']);
    expect(list[1].detail).toBe('Riprova.');
    expect(list[0].id).not.toBe(list[1].id);
  });

  it('removes a message after its life, 4 seconds by default', () => {
    service.add({ severity: 'success', summary: 'Breve.', life: 1000 });
    service.add({ severity: 'success', summary: 'Normale.' });
    vi.advanceTimersByTime(1000);
    expect(service.messages().map((m) => m.summary)).toEqual(['Normale.']);
    vi.advanceTimersByTime(3000);
    expect(service.messages()).toEqual([]);
  });

  it('keeps a message with life 0 until it is removed', () => {
    service.add({ severity: 'warn', summary: 'Fisso.', life: 0 });
    vi.advanceTimersByTime(60_000);
    expect(service.messages().length).toBe(1);
    service.remove(service.messages()[0].id);
    expect(service.messages()).toEqual([]);
  });

  it('ignores the removal of a message that has already expired', () => {
    service.add({ severity: 'success', summary: 'Uno.', life: 500 });
    const id = service.messages()[0].id;
    service.add({ severity: 'success', summary: 'Due.', life: 0 });
    vi.advanceTimersByTime(500);
    service.remove(id);
    expect(service.messages().map((m) => m.summary)).toEqual(['Due.']);
  });

  it('stops the expiry while paused and restarts it in full on resume', () => {
    service.add({ severity: 'success', summary: 'Prima.', life: 1000 });
    vi.advanceTimersByTime(800);
    service.pause();
    service.add({ severity: 'info', summary: 'Durante.', life: 1000 });
    vi.advanceTimersByTime(5000);
    expect(service.messages().length).toBe(2);

    service.resume();
    vi.advanceTimersByTime(999);
    expect(service.messages().length).toBe(2);
    vi.advanceTimersByTime(1);
    expect(service.messages()).toEqual([]);
  });

  it('names the record before the outcome, and keeps an error until it is closed', () => {
    service.addForRecord('Rossi $& {outcome}', { severity: 'success', summary: 'Deleted.' });
    service.addForRecord('Verdi', { severity: 'error', summary: 'Not deleted.' });
    service.addForRecord('', { severity: 'success', summary: 'Saved.' });
    expect(service.messages().map((m) => m.summary)).toEqual([
      'Rossi $& {outcome}: Deleted.',
      'Verdi: Not deleted.',
      'Saved.',
    ]);
    vi.advanceTimersByTime(60_000);
    expect(service.messages().map((m) => m.summary)).toEqual(['Verdi: Not deleted.']);
  });

  it('drops what was marked before a clear, and only that', () => {
    const before = service.mark();
    service.add({ severity: 'success', summary: 'Kept.' }, before);
    expect(service.messages()).toHaveLength(1);
    service.clear();
    service.add({ severity: 'success', summary: 'Old.' }, before);
    service.addForRecord('Rossi', { severity: 'success', summary: 'Old too.' }, before);
    service.add({ severity: 'warn', summary: 'Old warning.' }, before);
    expect(service.messages()).toEqual([]);
    service.add({ severity: 'success', summary: 'New.' }, service.mark());
    service.addForRecord('Verdi', { severity: 'success', summary: 'Saved.' });
    expect(service.messages().map((m) => m.summary)).toEqual(['New.', 'Verdi: Saved.']);
  });

  it('tells a failure of before a clear once, with no record and no detail', () => {
    const before = service.mark();
    service.clear();
    service.addForRecord(
      'Rossi',
      { severity: 'error', summary: 'Not saved.', detail: 'VAT taken.', announce: false },
      before,
    );
    service.add({ severity: 'error', summary: 'Verdi: not deleted.' }, before);
    const [told, ...others] = service.messages();
    expect(others).toEqual([]);
    expect(told).toEqual({
      id: told.id,
      severity: 'error',
      summary: 'A change did not complete.',
      life: 0,
    });
    // It stays until closed, and the next logout takes it away
    vi.advanceTimersByTime(60_000);
    expect(service.messages()).toHaveLength(1);
    service.clear();
    expect(service.messages()).toEqual([]);
    service.add({ severity: 'error', summary: 'Late again.' }, before);
    expect(service.messages().map((m) => m.summary)).toEqual(['A change did not complete.']);
  });

  it('clears every message and its timer', () => {
    service.add({ severity: 'info', summary: 'Uno.' });
    service.add({ severity: 'info', summary: 'Due.' });
    service.clear();
    expect(service.messages()).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });
});

// Componente: regione annunciata sempre presente, colori dai token, chiusura con la X
describe('FmcToast', () => {
  let fixture: ComponentFixture<FmcToast>;
  let el: HTMLElement;
  let service: FmcToastService;

  beforeEach(async () => {
    fixture = TestBed.createComponent(FmcToast);
    el = fixture.nativeElement as HTMLElement;
    service = TestBed.inject(FmcToastService);
    fixture.componentRef.setInput('top', '68px');
    await fixture.whenStable();
  });
  afterEach(() => service.clear());

  it('has an announced region even when empty, at the given distance from the top', () => {
    const region = el.querySelector<HTMLElement>('[role="status"]')!;
    expect(region.getAttribute('aria-live')).toBe('polite');
    const box = region.querySelector<HTMLElement>('.fmc-toast')!;
    expect(box.children.length).toBe(0);
    expect(box.style.top).toBe('68px');
  });

  it('shows summary, detail and icon with the colors of the severity', async () => {
    service.add({ severity: 'warn', summary: 'Attenzione.', detail: 'Controlla i dati.' });
    await fixture.whenStable();
    const item = el.querySelector<HTMLElement>('.fmc-toast-item')!;
    expect(item.textContent).toContain('Attenzione.');
    expect(item.textContent).toContain('Controlla i dati.');
    expect(item.classList).toContain('fmc-toast-warn');
    expect(item.querySelector('i')!.classList).toContain('bi-exclamation-triangle');
    expect(item.style.getPropertyValue('--fmc-toast-bg')).toBe('var(--brand-warning-bg)');
  });

  it('marks an error as an alert, the other severities only through the region', async () => {
    service.add({ severity: 'error', summary: 'Errore.' });
    service.add({ severity: 'info', summary: 'Info.' });
    await fixture.whenStable();
    const [error, info] = Array.from(el.querySelectorAll<HTMLElement>('.fmc-toast-item'));
    expect(error.getAttribute('role')).toBe('alert');
    expect(error.querySelector('i')!.classList).toContain('bi-x-circle');
    expect(error.style.getPropertyValue('--fmc-toast-border')).toBe('var(--brand-error-border)');
    expect(info.hasAttribute('role')).toBe(false);
    expect(info.style.getPropertyValue('--fmc-toast-text')).toBe('var(--brand-info-text)');
  });

  it('pauses the expiry with the mouse or the focus on the messages', async () => {
    const region = el.querySelector<HTMLElement>('.fmc-toast')!;
    const pause = vi.spyOn(service, 'pause');
    const resume = vi.spyOn(service, 'resume');
    region.dispatchEvent(new MouseEvent('mouseenter'));
    region.dispatchEvent(new FocusEvent('focusin'));
    region.dispatchEvent(new MouseEvent('mouseleave'));
    expect(resume).not.toHaveBeenCalled();
    region.dispatchEvent(new FocusEvent('focusout', { relatedTarget: document.body }));
    expect(pause).toHaveBeenCalled();
    expect(resume).toHaveBeenCalledTimes(1);
  });

  it('stands at the end of the page, or at the start or centre with align', async () => {
    const classes = () => el.querySelector('.fmc-toast')!.classList;
    expect(classes()).not.toContain('fmc-toast-start');
    expect(classes()).not.toContain('fmc-toast-center');
    fixture.componentRef.setInput('align', 'center');
    await fixture.whenStable();
    expect(classes()).toContain('fmc-toast-center');
    fixture.componentRef.setInput('align', 'start');
    await fixture.whenStable();
    expect(classes()).toContain('fmc-toast-start');
    expect(classes()).not.toContain('fmc-toast-center');
  });

  it('sits in the page with inline', async () => {
    fixture.componentRef.setInput('inline', true);
    await fixture.whenStable();
    expect(el.querySelector('.fmc-toast')!.classList).toContain('fmc-toast-inline');
  });

  it('closes a message with its named X', async () => {
    service.add({ severity: 'success', summary: 'Salvato.' });
    await fixture.whenStable();
    const close = el.querySelector<HTMLButtonElement>('.fmc-toast-close')!;
    expect(close.getAttribute('aria-label')).toBe('Close');
    close.click();
    await fixture.whenStable();
    expect(el.querySelector('.fmc-toast-item')).toBeNull();
  });

  const box = () => el.querySelector<HTMLElement>('.fmc-toast')!;
  const isOpen = () => box().hasAttribute('data-popover-open');
  const add = (more: object = {}) =>
    service.add({ severity: 'success', summary: 'Salvato.', life: 0, ...more });

  it('goes to the top layer while it has messages, and closes when it is empty', async () => {
    expect(box().getAttribute('popover')).toBe('manual');
    expect(isOpen()).toBe(false);
    add();
    await fixture.whenStable();
    expect(isOpen()).toBe(true);
    // The live region is outside the popover, so it is there also while this is closed
    expect(box().parentElement!.getAttribute('role')).toBe('status');
    service.clear();
    await fixture.whenStable();
    expect(isOpen()).toBe(false);
  });

  it('comes back above a modal window opened after it', async () => {
    add();
    await fixture.whenStable();
    const calls: string[] = [];
    box().hidePopover = () => void calls.push('hide');
    box().showPopover = () => void calls.push('show');
    const dialog = document.createElement('dialog');
    document.body.appendChild(dialog);
    try {
      dialog.showModal();
      await new Promise((resolve) => setTimeout(resolve));
      expect(calls).toEqual(['hide', 'show']);
    } finally {
      dialog.remove();
    }
  });

  it('does not take the focus away from its own X to do it', async () => {
    add();
    await fixture.whenStable();
    document.body.appendChild(el);
    el.querySelector<HTMLButtonElement>('.fmc-toast-close')!.focus();
    const hide = vi.fn();
    box().hidePopover = hide;
    const dialog = document.createElement('dialog');
    document.body.appendChild(dialog);
    try {
      dialog.setAttribute('open', '');
      await new Promise((resolve) => setTimeout(resolve));
      expect(hide).not.toHaveBeenCalled();
    } finally {
      dialog.remove();
      el.remove();
    }
  });

  it('keeps a toast that is only visual out of the accessibility tree and of the Tab order', async () => {
    add({ severity: 'error', announce: false });
    await fixture.whenStable();
    const item = el.querySelector<HTMLElement>('.fmc-toast-item')!;
    expect(item.getAttribute('aria-hidden')).toBe('true');
    expect(item.hasAttribute('role')).toBe(false);
    const close = item.querySelector<HTMLButtonElement>('.fmc-toast-close')!;
    expect(close.getAttribute('tabindex')).toBe('-1');
    // A click must not move the focus into a hidden subtree
    const down = new MouseEvent('mousedown', { cancelable: true });
    close.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    close.click();
    await fixture.whenStable();
    expect(el.querySelector('.fmc-toast-item')).toBeNull();
  });
});
