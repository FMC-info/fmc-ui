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
    const tag = host.querySelector('p-tag')!;
    expect(tag.textContent?.trim()).toBe('update');
    expect(tag.classList).toContain('p-tag-warn');
    expect(host.querySelector('.fmc-log-info')?.textContent).toBe('Contratto #4');
  });

  it('lists the changes with label (or field), old and new, dashes for empty values', () => {
    const host = render(
      {
        changes: [
          { field: 'price', label: 'Prezzo', old: 10, new: 12 },
          { field: 'notes', old: null, new: '[REDACTED]' },
        ],
      },
      { fieldLabel: 'Field', oldLabel: 'Before', newLabel: 'After' },
    );
    const heads = [...host.querySelectorAll('thead th')].map((t) => t.textContent);
    expect(heads).toEqual(['Field', 'Before', 'After']);
    const rows = [...host.querySelectorAll('tbody tr')].map((r) =>
      [...r.children].map((c) => c.textContent),
    );
    expect(rows).toEqual([
      ['Prezzo', '10', '12'],
      ['notes', '—', '[REDACTED]'],
    ]);
    expect(host.querySelector('tbody th')?.getAttribute('scope')).toBe('row');
    expect(host.querySelector('table')?.getAttribute('aria-label')).toBe('Modifiche');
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
