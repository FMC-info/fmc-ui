import { TestBed } from '@angular/core/testing';
import { FmcLogDetail, FmcLogDetailData, hasFmcLogDetail } from './log-detail';

describe('@fmc/ui/log', () => {
  const render = (detail: FmcLogDetailData, inputs: Record<string, unknown> = {}) => {
    const fixture = TestBed.createComponent(FmcLogDetail);
    fixture.componentRef.setInput('detail', detail);
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('shows the action with the colour of the severity and the description', () => {
    const host = render({ action: 'update', info: 'Contratto #4' }, { type: 'W' });
    const tag = host.querySelector('.fmc-log-action')!;
    expect(tag.textContent?.trim()).toBe('update');
    expect(tag.classList).toContain('badge-warning');
    expect(host.querySelector('.fmc-log-info')?.textContent).toBe('Contratto #4');
  });

  it('shows the message of the row at the top as plain text, above everything else', () => {
    const host = render(
      { action: 'update', info: 'Contratto #4', changes: [{ field: 'a', old: 1, new: 2 }] },
      { message: 'Contract updated by <b>Mario</b>' },
    );
    const message = host.querySelector('.fmc-log-message')!;
    expect(message.textContent).toBe('Contract updated by <b>Mario</b>');
    expect(message.querySelector('b')).toBeNull();
    const all = Array.from(host.querySelector('.fmc-log-detail')!.children);
    expect(all[0]).toBe(message);
    // Niente di ciò che c'era viene tolto
    expect(host.querySelector('.fmc-log-action')).not.toBeNull();
    expect(host.querySelector('.fmc-log-info')).not.toBeNull();
    expect(host.querySelector('.fmc-log-changes')).not.toBeNull();
  });

  it('shows nothing extra without a message, or with an empty one', () => {
    for (const inputs of [{}, { message: null }, { message: '' }]) {
      const host = render({ action: 'create' }, inputs);
      expect(host.querySelector('.fmc-log-message')).toBeNull();
    }
  });

  it('gives every severity its badge, info for an unknown or missing one', () => {
    const expected: Record<string, string> = {
      I: 'badge-info',
      W: 'badge-warning',
      E: 'badge-error',
      C: 'badge-error',
      S: 'badge-neutral',
      F: 'badge-neutral',
      X: 'badge-info',
      '': 'badge-info',
    };
    for (const [type, badge] of Object.entries(expected)) {
      const host = render({ action: 'create' }, { type });
      const classes = host.querySelector('.fmc-log-action')!.classList;
      expect(classes, type).toContain(badge);
      expect(classes).toContain('badge-soft');
    }
  });

  it('lists the changes with label (or field), old and new, dashes for empty values', () => {
    const host = render(
      {
        changes: [
          { field: 'price', label: 'Prezzo', old: 10, new: 12 },
          { field: 'notes', old: null, new: '[REDACTED]' },
        ],
      },
      { fieldLabel: 'Campo', oldLabel: 'Prima', newLabel: 'Dopo' },
    );
    const heads = [...host.querySelectorAll('thead th')].map((t) => t.textContent);
    expect(heads).toEqual(['Campo', 'Prima', 'Dopo']);
    const rows = [...host.querySelectorAll('tbody tr')].map((r) =>
      [...r.children].map((c) => c.textContent),
    );
    expect(rows).toEqual([
      ['Prezzo', '10', '12'],
      ['notes', '—', '[REDACTED]'],
    ]);
    expect(host.querySelector('tbody th')?.getAttribute('scope')).toBe('row');
    expect(host.querySelector('table')?.getAttribute('aria-label')).toBe('Changes');
  });

  it('shows the snapshot as a list of keys and values', () => {
    const host = render({ data: { name: 'Alpha', tags: ['a', 'b'], email: '' } });
    const rows = [...host.querySelectorAll('.fmc-log-data-row')].map((r) => [
      r.querySelector('dt')?.textContent,
      r.querySelector('dd')?.textContent,
    ]);
    expect(rows).toEqual([
      ['name', 'Alpha'],
      ['tags', '["a","b"]'],
      ['email', '—'],
    ]);
  });

  it('says whether there is something to open', () => {
    expect(hasFmcLogDetail(null)).toBe(false);
    expect(hasFmcLogDetail({ action: 'login', info: 'ok' })).toBe(false);
    expect(hasFmcLogDetail({ changes: [], data: {} })).toBe(false);
    expect(hasFmcLogDetail({ changes: [{ field: 'a', old: 1, new: 2 }] })).toBe(true);
    expect(hasFmcLogDetail({ data: { a: 1 } })).toBe(true);
  });
});
