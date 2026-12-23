import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FmcMessage, FmcMessageState } from './message';

describe('FmcMessage', () => {
  let fixture: ComponentFixture<FmcMessage>;
  let el: HTMLElement;

  const set = async (inputs: Record<string, unknown>) => {
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    await fixture.whenStable();
  };
  const region = (role: string) => el.querySelector<HTMLElement>(`[role="${role}"]`);
  const box = () => el.querySelector<HTMLElement>('.alert');

  beforeEach(async () => {
    fixture = TestBed.createComponent(FmcMessage);
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('has its status region before there is anything to say, and takes no room', () => {
    expect(region('status')!.children).toHaveLength(0);
    expect(region('alert')).toBeNull();
    expect(el.classList).toContain('fmc-message-empty');
  });

  it.each([
    ['success', 'alert-success', 'bi-check-circle'],
    ['info', 'alert-info', 'bi-info-circle'],
    ['warn', 'alert-warning', 'bi-exclamation-triangle'],
  ])('says %s in the status region, with its colour and icon', async (severity, tone, icon) => {
    const status = region('status');
    await set({ severity, summary: 'Saved.', detail: 'All of it.' });
    // The same region as before: that is what gets announced
    expect(region('status')).toBe(status);
    expect(status!.textContent).toContain('Saved.');
    expect(status!.textContent).toContain('All of it.');
    expect(box()!.classList).toContain('alert');
    expect(box()!.classList).toContain(tone);
    expect(box()!.querySelector('i')!.classList).toContain(icon);
    expect(el.classList).not.toContain('fmc-message-empty');
  });

  it('says an error as an alert, outside the status region', async () => {
    await set({ severity: 'error', summary: 'No.' });
    expect(region('alert')!.textContent).toContain('No.');
    expect(region('status')!.children).toHaveLength(0);
    expect(box()!.classList).toContain('alert-error');
    expect(box()!.querySelector('i')!.classList).toContain('bi-x-circle');
  });

  it('has a named X that asks to close, and none with closable false', async () => {
    let closed = 0;
    fixture.componentInstance.closed.subscribe(() => closed++);
    await set({ summary: 'Saved.' });
    const close = el.querySelector<HTMLButtonElement>('button')!;
    expect(close.getAttribute('aria-label')).toBe('Close');
    expect(close.type).toBe('button');
    close.click();
    expect(closed).toBe(1);
    // The owner empties it
    expect(box()).not.toBeNull();
    await set({ summary: null });
    expect(box()).toBeNull();
    await set({ summary: 'Saved.', closable: false });
    expect(el.querySelector('button')).toBeNull();
  });
});

describe('FmcMessageState', () => {
  it('keeps one message at a time until it is cleared', () => {
    const state = new FmcMessageState();
    expect(state.summary()).toBeNull();
    state.success('Saved.');
    expect([state.severity(), state.summary(), state.detail()]).toEqual([
      'success',
      'Saved.',
      null,
    ]);
    state.error('No.', 'Why.');
    expect([state.severity(), state.summary(), state.detail()]).toEqual(['error', 'No.', 'Why.']);
    state.show({ severity: 'warn', summary: 'Careful.' });
    expect(state.severity()).toBe('warn');
    state.clear();
    expect(state.summary()).toBeNull();
  });
});
