import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FmcDataTable } from './data-table';
import { fmcNextOrdering, fmcSortKey, fmcSortState } from './table-logic';
import type { FmcColumn } from './table-types';

interface Row {
  id: number;
  name: string;
  team: string;
}

describe('fmcSortKey, fmcSortState and fmcNextOrdering', () => {
  const name = { key: 'name' };
  const team = { key: 'team', sortKey: 'team__name' };

  it('sorts by the column key, or by sortKey when the backend names it differently', () => {
    expect(fmcSortKey(name)).toBe('name');
    expect(fmcSortKey(team)).toBe('team__name');
  });

  it('reads the direction of a column from the ordering', () => {
    expect(fmcSortState('name', name)).toBe('ascending');
    expect(fmcSortState('-name', name)).toBe('descending');
    expect(fmcSortState('', name)).toBe('none');
    expect(fmcSortState('-team__name', name)).toBe('none');
    expect(fmcSortState('-team__name', team)).toBe('descending');
  });

  it('goes none, ascending, descending, none', () => {
    expect(fmcNextOrdering('', name)).toBe('name');
    expect(fmcNextOrdering('name', name)).toBe('-name');
    expect(fmcNextOrdering('-name', name)).toBe('');
  });

  it('starts another column from ascending, whatever the current one', () => {
    expect(fmcNextOrdering('-name', team)).toBe('team__name');
    expect(fmcNextOrdering('team__name', name)).toBe('name');
  });
});

@Component({
  imports: [FmcDataTable],
  template: `
    <fmc-data-table
      [columns]="columns"
      [rows]="rows"
      [ordering]="ordering()"
      (orderingChange)="ordering.set($event); changes.push($event)"
    />
  `,
})
class Host {
  readonly columns: FmcColumn<Row>[] = [
    { key: 'name', label: 'Name', sortable: true },
    { key: 'team', label: 'Team', sortable: true, sortKey: 'team__name' },
    { key: 'id', label: 'Id' },
  ];
  readonly rows: Row[] = [{ id: 1, name: 'Rossi', team: 'Blue' }];
  readonly ordering = signal('');
  readonly changes: string[] = [];
}

describe('FmcDataTable sorting', () => {
  async function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const heads = () => Array.from(root.querySelectorAll<HTMLElement>('thead th'));
    const click = async (label: string) => {
      root.querySelector<HTMLButtonElement>(`button[aria-label="Sort by ${label}"]`)!.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    return { host: fixture.componentInstance, heads, click, root };
  }

  it('draws a button with a name only on the sortable headers, and aria-sort on them only', async () => {
    const { heads, root } = await setup();
    expect(root.querySelectorAll('thead button.fmc-table-sort').length).toBe(2);
    const [name, team, id] = heads();
    expect(name.getAttribute('aria-sort')).toBe('none');
    expect(team.getAttribute('aria-sort')).toBe('none');
    expect(id.hasAttribute('aria-sort')).toBe(false);
    expect(id.querySelector('button')).toBeNull();
    expect(name.querySelector('button')?.getAttribute('type')).toBe('button');
  });

  it('emits the next ordering and shows the direction in aria-sort', async () => {
    const { host, heads, click } = await setup();
    await click('Name');
    expect(host.changes).toEqual(['name']);
    expect(heads()[0].getAttribute('aria-sort')).toBe('ascending');
    await click('Name');
    expect(host.changes).toEqual(['name', '-name']);
    expect(heads()[0].getAttribute('aria-sort')).toBe('descending');
    await click('Name');
    expect(host.changes).toEqual(['name', '-name', '']);
    expect(heads()[0].getAttribute('aria-sort')).toBe('none');
  });

  it('sorts a column by its sortKey, leaving the other headers unsorted', async () => {
    const { host, heads, click } = await setup();
    await click('Team');
    expect(host.changes).toEqual(['team__name']);
    expect(heads()[1].getAttribute('aria-sort')).toBe('ascending');
    expect(heads()[0].getAttribute('aria-sort')).toBe('none');
  });
});
