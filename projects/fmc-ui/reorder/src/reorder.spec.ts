import { LiveAnnouncer } from '@angular/cdk/a11y';
import { CdkDrag, CdkDragDrop, CdkDropList } from '@angular/cdk/drag-drop';
import { Component, ErrorHandler, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { fmcMoveItem } from './move-item';
import { FmcReorderButtons, FmcReorderEvent, FmcReorderList, FmcReorderRow } from './reorder';
import { FmcReorderCatalog } from './reorder-catalog';
import { FMC_REORDER_TEXTS, FMC_REORDER_TEXTS_EN } from '@fmc/ui/texts';
import { fmcReorderFormat } from './reorder-format';

interface Row {
  id: number;
  name: string;
}

const ROWS: Row[] = [
  { id: 1, name: 'Alpha' },
  { id: 2, name: 'Beta' },
  { id: 3, name: 'Gamma' },
];

// Il progetto applica subito l'ordine proposto. Righe tracciate per id: il DOM si sposta soltanto
@Component({
  imports: [FmcReorderList, FmcReorderRow, FmcReorderButtons],
  template: `
    <table>
      <tbody
        fmcReorderList
        [items]="items()"
        [disabled]="disabled()"
        (reordered)="onReordered($event)"
      >
        @for (row of rows(); track row.id) {
          <tr [fmcReorderRow]="row.id">
            <td><fmc-reorder-buttons /></td>
            <td>{{ row.name }}</td>
          </tr>
        }
      </tbody>
    </table>
  `,
})
class ByIdHost {
  readonly rows = signal<Row[]>(ROWS);
  readonly disabled = signal(false);
  // Un `items` che non coincide con le righe nel DOM
  readonly mismatch = signal(false);
  readonly events: FmcReorderEvent[] = [];
  apply = true;

  items(): Row[] {
    return this.mismatch() ? this.rows().slice(0, 2) : this.rows();
  }

  failNext = false;

  onReordered(event: FmcReorderEvent): void {
    this.events.push(event);
    if (this.failNext) {
      this.failNext = false;
      throw new Error('boom');
    }
    if (!this.apply) return;
    const byId = new Map(this.rows().map((row) => [row.id, row]));
    this.rows.set(event.ids.map((id) => byId.get(id as number)!));
  }
}

// Righe tracciate per oggetto e ricreate a ogni ordine: tutto il DOM si rifà e il focus si perde
@Component({
  imports: [FmcReorderList, FmcReorderRow, FmcReorderButtons],
  template: `
    <ul fmcReorderList [items]="rows()" (reordered)="onReordered($event)">
      @for (row of rows(); track row) {
        <li [fmcReorderRow]="row.id"><fmc-reorder-buttons /> {{ row.name }}</li>
      }
    </ul>
  `,
})
class RecreatedHost {
  readonly rows = signal<Row[]>(ROWS.map((row) => ({ ...row })));

  onReordered(event: FmcReorderEvent): void {
    const byId = new Map(this.rows().map((row) => [row.id, row]));
    this.rows.set(event.ids.map((id) => ({ ...byId.get(id as number)! })));
  }
}

// Due liste nella stessa pagina, con gli stessi id
@Component({
  selector: 'fmc-two-lists-host',
  imports: [FmcReorderList, FmcReorderRow, FmcReorderButtons],
  template: `
    <ul data-list="a" fmcReorderList [items]="a()" (reordered)="eventsA.push($event)">
      @for (row of a(); track row.id) {
        <li [fmcReorderRow]="row.id"><fmc-reorder-buttons /></li>
      }
    </ul>
    <ul data-list="b" fmcReorderList [items]="b()" (reordered)="eventsB.push($event)">
      @for (row of b(); track row.id) {
        <li [fmcReorderRow]="row.id"><fmc-reorder-buttons /></li>
      }
    </ul>
  `,
})
class TwoListsHost {
  readonly a = signal<Row[]>(ROWS.slice(0, 2));
  readonly b = signal<Row[]>(ROWS.slice(0, 2));
  readonly eventsA: FmcReorderEvent[] = [];
  readonly eventsB: FmcReorderEvent[] = [];
}

// Id stringa e nomi vuoti
@Component({
  selector: 'fmc-string-host',
  imports: [FmcReorderList, FmcReorderRow, FmcReorderButtons],
  template: `
    <ul fmcReorderList [items]="rows()" (reordered)="onReordered($event)">
      @for (row of rows(); track row.id) {
        <li [fmcReorderRow]="row.id"><fmc-reorder-buttons /></li>
      }
    </ul>
  `,
})
class StringHost {
  readonly rows = signal([
    { id: 'a', name: '' },
    { id: 'b', name: 'Bravo' },
    { id: 'c', name: '' },
  ]);
  readonly events: FmcReorderEvent[] = [];

  onReordered(event: FmcReorderEvent): void {
    this.events.push(event);
    const byId = new Map(this.rows().map((row) => [row.id, row]));
    this.rows.set(event.ids.map((id) => byId.get(id as string)!));
  }
}

describe('fmcMoveItem', () => {
  it('moves an item down and up, returning a new list', () => {
    const items = ['a', 'b', 'c', 'd'];
    expect(fmcMoveItem(items, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(fmcMoveItem(items, 3, 1)).toEqual(['a', 'd', 'b', 'c']);
    expect(items).toEqual(['a', 'b', 'c', 'd']);
  });

  it('keeps the list when from equals to or from is not in the list', () => {
    const items = ['a', 'b', 'c'];
    expect(fmcMoveItem(items, 1, 1)).toEqual(items);
    expect(fmcMoveItem(items, -1, 1)).toEqual(items);
    expect(fmcMoveItem(items, 3, 0)).toEqual(items);
    expect(fmcMoveItem(items, 0.5, 1)).toEqual(items);
    expect(fmcMoveItem(items, 1, Number.NaN)).toEqual(items);
  });

  it('stops at the edges when to is out of range', () => {
    expect(fmcMoveItem(['a', 'b', 'c'], 1, 99)).toEqual(['a', 'c', 'b']);
    expect(fmcMoveItem(['a', 'b', 'c'], 1, -5)).toEqual(['b', 'a', 'c']);
  });

  it('handles empty and one-item lists', () => {
    expect(fmcMoveItem([], 0, 1)).toEqual([]);
    expect(fmcMoveItem(['a'], 0, 3)).toEqual(['a']);
  });

  it('returns a copy even when nothing moves', () => {
    const items = ['a', 'b'];
    expect(fmcMoveItem(items, 0, 0)).not.toBe(items);
  });
});

describe('fmcReorderFormat', () => {
  it('fills the placeholders and leaves unknown ones alone', () => {
    const text = fmcReorderFormat('{name}: {position} of {total} {x}', {
      name: 'A',
      position: 2,
      total: 5,
    });
    expect(text).toBe('A: 2 of 5 {x}');
  });
});

describe('@fmc/ui/reorder', () => {
  afterEach(() => vi.restoreAllMocks());

  const render = async <T>(host: new () => T): Promise<ComponentFixture<T>> => {
    const fixture = TestBed.createComponent(host);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  };

  const settle = async (fixture: ComponentFixture<unknown>) => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  const rowsOf = (fixture: ComponentFixture<unknown>): HTMLElement[] =>
    Array.from(fixture.nativeElement.querySelectorAll('.fmc-reorder-row'));
  const names = (fixture: ComponentFixture<unknown>): string[] =>
    rowsOf(fixture).map((row) => row.textContent!.trim());
  const button = (row: HTMLElement, which: 'up' | 'down'): HTMLButtonElement =>
    row.querySelectorAll<HTMLButtonElement>('button.fmc-reorder-button')[which === 'up' ? 0 : 1];

  describe('buttons', () => {
    it('are type=button with the row name in the accessible name', async () => {
      const fixture = await render(ByIdHost);
      const [first, second] = rowsOf(fixture);
      expect(button(first, 'up').type).toBe('button');
      expect(button(first, 'up').getAttribute('aria-label')).toBe('Move up: Alpha');
      expect(button(second, 'down').getAttribute('aria-label')).toBe('Move down: Beta');
    });

    it('hides the handle from assistive technology and from the tab order', async () => {
      const fixture = await render(ByIdHost);
      const handle = rowsOf(fixture)[0].querySelector<HTMLElement>('.fmc-reorder-handle')!;
      expect(handle.getAttribute('aria-hidden')).toBe('true');
      expect(handle.tabIndex).toBe(-1);
    });

    it('emit the new order when Down is clicked', async () => {
      const fixture = await render(ByIdHost);
      button(rowsOf(fixture)[0], 'down').click();
      await settle(fixture);
      expect(fixture.componentInstance.events).toEqual([
        { ids: [2, 1, 3], previousIndex: 0, currentIndex: 1, id: 1 },
      ]);
      expect(names(fixture)).toEqual(['Beta', 'Alpha', 'Gamma']);
    });

    it('emit the new order when Up is clicked', async () => {
      const fixture = await render(ByIdHost);
      button(rowsOf(fixture)[2], 'up').click();
      await settle(fixture);
      expect(fixture.componentInstance.events).toEqual([
        { ids: [1, 3, 2], previousIndex: 2, currentIndex: 1, id: 3 },
      ]);
    });

    it('are aria-disabled, not disabled, on the first and last row, and do nothing', async () => {
      const fixture = await render(ByIdHost);
      const [first, , last] = rowsOf(fixture);
      expect(button(first, 'up').getAttribute('aria-disabled')).toBe('true');
      expect(button(first, 'up').disabled).toBe(false);
      expect(button(first, 'down').hasAttribute('aria-disabled')).toBe(false);
      expect(button(last, 'down').getAttribute('aria-disabled')).toBe('true');
      expect(button(last, 'up').hasAttribute('aria-disabled')).toBe(false);
      button(first, 'up').click();
      button(last, 'down').click();
      expect(fixture.componentInstance.events).toEqual([]);
    });

    it('follow the new order: the edge rows change after a move', async () => {
      const fixture = await render(ByIdHost);
      button(rowsOf(fixture)[0], 'down').click();
      await settle(fixture);
      const [first] = rowsOf(fixture);
      expect(first.textContent).toContain('Beta');
      expect(button(first, 'up').getAttribute('aria-disabled')).toBe('true');
      expect(button(first, 'up').getAttribute('aria-label')).toBe('Move up: Beta');
    });
  });

  describe('focus', () => {
    it('stays on the same button of the same row when the DOM nodes are only moved', async () => {
      const fixture = await render(ByIdHost);
      button(rowsOf(fixture)[0], 'down').focus();
      button(rowsOf(fixture)[0], 'down').click();
      await settle(fixture);
      const alpha = rowsOf(fixture)[1];
      expect(alpha.textContent).toContain('Alpha');
      expect(document.activeElement).toBe(button(alpha, 'down'));
    });

    it('follows the row when the project recreates every row', async () => {
      const fixture = await render(RecreatedHost);
      const before = rowsOf(fixture)[1];
      button(before, 'up').focus();
      button(before, 'up').click();
      await settle(fixture);
      const rows = rowsOf(fixture);
      expect(rows[0]).not.toBe(before);
      expect(rows[0].textContent).toContain('Beta');
      expect(document.activeElement).toBe(button(rows[0], 'up'));
    });

    it('is restored also when the project applies the order later (after saving)', async () => {
      const fixture = await render(ByIdHost);
      fixture.componentInstance.apply = false;
      button(rowsOf(fixture)[0], 'down').focus();
      button(rowsOf(fixture)[0], 'down').click();
      await settle(fixture);
      // Il progetto ha salvato e ora applica l'ordine; nel frattempo il focus si è perso
      (document.activeElement as HTMLElement).blur();
      fixture.componentInstance.rows.set([ROWS[1], ROWS[0], ROWS[2]]);
      await settle(fixture);
      expect(document.activeElement).toBe(button(rowsOf(fixture)[1], 'down'));
    });

    it('is not taken from a field the user went to in the meantime', async () => {
      const fixture = await render(ByIdHost);
      fixture.componentInstance.apply = false;
      button(rowsOf(fixture)[0], 'down').click();
      const input = document.createElement('input');
      document.body.appendChild(input);
      input.focus();
      fixture.componentInstance.rows.set([ROWS[1], ROWS[0], ROWS[2]]);
      await settle(fixture);
      expect(document.activeElement).toBe(input);
      input.remove();
    });
  });

  describe('announcement', () => {
    it('says the row name, its position and the total, politely', async () => {
      const fixture = await render(ByIdHost);
      const announce = vi.spyOn(TestBed.inject(LiveAnnouncer), 'announce');
      button(rowsOf(fixture)[0], 'down').click();
      await settle(fixture);
      expect(announce).toHaveBeenCalledExactlyOnceWith('Alpha: position 2 of 3', 'polite');
    });

    it('creates a polite live region', async () => {
      const fixture = await render(ByIdHost);
      button(rowsOf(fixture)[0], 'down').click();
      await settle(fixture);
      const region = document.querySelector('.cdk-live-announcer-element');
      expect(region?.getAttribute('aria-live')).toBe('polite');
    });

    it('waits for the project: nothing is said while items has not changed', async () => {
      const fixture = await render(ByIdHost);
      const announce = vi.spyOn(TestBed.inject(LiveAnnouncer), 'announce');
      fixture.componentInstance.apply = false;
      button(rowsOf(fixture)[0], 'down').click();
      await settle(fixture);
      expect(announce).not.toHaveBeenCalled();
      fixture.componentInstance.rows.set([ROWS[1], ROWS[0], ROWS[2]]);
      await settle(fixture);
      expect(announce).toHaveBeenCalledExactlyOnceWith('Alpha: position 2 of 3', 'polite');
    });

    it('says the row went back when the project restores the old order', async () => {
      const fixture = await render(ByIdHost);
      const announce = vi.spyOn(TestBed.inject(LiveAnnouncer), 'announce');
      button(rowsOf(fixture)[0], 'down').focus();
      button(rowsOf(fixture)[0], 'down').click();
      await settle(fixture);
      fixture.componentInstance.rows.set(ROWS);
      await settle(fixture);
      expect(announce).toHaveBeenLastCalledWith('Alpha: not moved, position 1 of 3', 'polite');
      expect(announce).toHaveBeenCalledTimes(2);
      // Anche sul secondo cambio il focus segue il pulsante
      expect(document.activeElement).toBe(button(rowsOf(fixture)[0], 'down'));
    });

    it('says nothing when the project refuses and keeps the old order', async () => {
      const fixture = await render(ByIdHost);
      const announce = vi.spyOn(TestBed.inject(LiveAnnouncer), 'announce');
      fixture.componentInstance.apply = false;
      const down = button(rowsOf(fixture)[0], 'down');
      down.focus();
      down.click();
      await settle(fixture);
      expect(fixture.componentInstance.events.length).toBe(1);
      expect(names(fixture)).toEqual(['Alpha', 'Beta', 'Gamma']);
      expect(announce).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(down);
    });

    it('does not announce an unrelated change of items', async () => {
      const fixture = await render(ByIdHost);
      const announce = vi.spyOn(TestBed.inject(LiveAnnouncer), 'announce');
      fixture.componentInstance.apply = false;
      button(rowsOf(fixture)[0], 'down').click();
      fixture.componentInstance.rows.set([ROWS[2], ROWS[1], ROWS[0]]);
      await settle(fixture);
      expect(announce).not.toHaveBeenCalled();
    });

    it('uses the row number when the name is empty, and works with string ids', async () => {
      const fixture = await render(StringHost);
      const announce = vi.spyOn(TestBed.inject(LiveAnnouncer), 'announce');
      const [first, second] = rowsOf(fixture);
      expect(button(first, 'down').getAttribute('aria-label')).toBe('Move down: 1');
      expect(button(second, 'up').getAttribute('aria-label')).toBe('Move up: Bravo');
      button(first, 'down').click();
      await settle(fixture);
      expect(fixture.componentInstance.events).toEqual([
        { ids: ['b', 'a', 'c'], previousIndex: 0, currentIndex: 1, id: 'a' },
      ]);
      expect(announce).toHaveBeenCalledExactlyOnceWith('2: position 2 of 3', 'polite');
    });
  });

  describe('proposals', () => {
    it('ignores every other button proposal until the next render', async () => {
      const fixture = await render(ByIdHost);
      fixture.componentInstance.apply = false;
      button(rowsOf(fixture)[0], 'down').click();
      button(rowsOf(fixture)[0], 'down').click();
      button(rowsOf(fixture)[1], 'down').click();
      expect(fixture.componentInstance.events.length).toBe(1);
    });

    it('accepts a new proposal after the render, also when the project refused', async () => {
      const fixture = await render(ByIdHost);
      fixture.componentInstance.apply = false;
      button(rowsOf(fixture)[0], 'down').click();
      await settle(fixture);
      expect(names(fixture)).toEqual(['Alpha', 'Beta', 'Gamma']);
      button(rowsOf(fixture)[0], 'down').click();
      expect(fixture.componentInstance.events.length).toBe(2);
    });

    it('does not block a drop, even right after a click', async () => {
      const fixture = await render(ByIdHost);
      fixture.componentInstance.apply = false;
      button(rowsOf(fixture)[0], 'down').click();
      fixture.debugElement
        .query(By.directive(CdkDropList))
        .injector.get(CdkDropList)
        .dropped.emit({ previousIndex: 2, currentIndex: 1 } as CdkDragDrop<unknown>);
      expect(fixture.componentInstance.events.length).toBe(2);
    });

    it('announces moved and notMoved also after 15 seconds when the list is disabled', async () => {
      const fixture = await render(ByIdHost);
      const announce = vi.spyOn(TestBed.inject(LiveAnnouncer), 'announce');
      const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
      fixture.componentInstance.apply = false;
      const down = button(rowsOf(fixture)[0], 'down');
      down.focus();
      down.click();
      fixture.componentInstance.disabled.set(true);
      await settle(fixture);
      // Il salvataggio dura 15 secondi, poi il progetto applica l'ordine; il focus si è perso
      now.mockReturnValue(1_000_000 + 15_000);
      (document.activeElement as HTMLElement).blur();
      fixture.componentInstance.rows.set([ROWS[1], ROWS[0], ROWS[2]]);
      await settle(fixture);
      expect(announce).toHaveBeenLastCalledWith('Alpha: position 2 of 3', 'polite');
      expect(document.activeElement).toBe(button(rowsOf(fixture)[1], 'down'));
      // E dopo altri 15 secondi il progetto rimette l'ordine di prima
      now.mockReturnValue(1_000_000 + 30_000);
      (document.activeElement as HTMLElement).blur();
      fixture.componentInstance.rows.set(ROWS);
      await settle(fixture);
      expect(announce).toHaveBeenLastCalledWith('Alpha: not moved, position 1 of 3', 'polite');
      expect(document.activeElement).toBe(button(rowsOf(fixture)[0], 'down'));
    });

    it('keeps the proposal open when the project re-reads the same order, then rolls back', async () => {
      const fixture = await render(ByIdHost);
      const announce = vi.spyOn(TestBed.inject(LiveAnnouncer), 'announce');
      button(rowsOf(fixture)[0], 'down').click();
      await settle(fixture);
      fixture.componentInstance.rows.set([...fixture.componentInstance.rows()]);
      await settle(fixture);
      expect(announce).toHaveBeenCalledTimes(1);
      fixture.componentInstance.rows.set(ROWS);
      await settle(fixture);
      expect(announce).toHaveBeenLastCalledWith('Alpha: not moved, position 1 of 3', 'polite');
    });

    it('does not put the focus back when the user clicked elsewhere', async () => {
      const fixture = await render(ByIdHost);
      fixture.componentInstance.apply = false;
      const down = button(rowsOf(fixture)[0], 'down');
      down.focus();
      down.click();
      // Un clic su un'area vuota: il focus va sul body e l'utente ha scelto di stare lì
      document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      down.blur();
      fixture.componentInstance.rows.set([ROWS[1], ROWS[0], ROWS[2]]);
      await settle(fixture);
      expect(document.activeElement).toBe(document.body);
    });

    it('no longer announces or moves the focus when items changes after the 10 seconds', async () => {
      const fixture = await render(ByIdHost);
      const announce = vi.spyOn(TestBed.inject(LiveAnnouncer), 'announce');
      fixture.componentInstance.apply = false;
      const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
      button(rowsOf(fixture)[0], 'down').focus();
      button(rowsOf(fixture)[0], 'down').click();
      now.mockReturnValue(1_000_000 + 10_001);
      (document.activeElement as HTMLElement).blur();
      fixture.componentInstance.rows.set([ROWS[1], ROWS[0], ROWS[2]]);
      await settle(fixture);
      expect(announce).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(document.body);
    });

    it('does not take the focus from another button, even in the same list', async () => {
      const fixture = await render(ByIdHost);
      fixture.componentInstance.apply = false;
      button(rowsOf(fixture)[0], 'down').click();
      const other = button(rowsOf(fixture)[2], 'up');
      other.focus();
      fixture.componentInstance.rows.set([ROWS[1], ROWS[0], ROWS[2]]);
      await settle(fixture);
      expect(document.activeElement).toBe(other);
    });

    it('proposes nothing and reports in development when the rows do not match items', async () => {
      const fixture = await render(ByIdHost);
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      fixture.componentInstance.mismatch.set(true);
      await settle(fixture);
      button(rowsOf(fixture)[0], 'down').click();
      expect(fixture.componentInstance.events).toEqual([]);
      expect(error).toHaveBeenCalledTimes(1);
      expect(String(error.mock.calls[0][0])).toContain('fmcReorderList');
    });

    it('removes the pointer listener when the list is destroyed with a proposal open', async () => {
      const fixture = await render(ByIdHost);
      fixture.componentInstance.apply = false;
      const add = vi.spyOn(document, 'addEventListener');
      const remove = vi.spyOn(document, 'removeEventListener');
      button(rowsOf(fixture)[0], 'down').click();
      const added = add.mock.calls.find((call) => call[0] === 'pointerdown');
      expect(added).toBeDefined();
      fixture.destroy();
      expect(remove).toHaveBeenCalledWith('pointerdown', added![1], true);
    });

    it('closes the proposal by itself after the saving, so a later unrelated change is not announced', async () => {
      const fixture = await render(ByIdHost);
      const announce = vi.spyOn(TestBed.inject(LiveAnnouncer), 'announce');
      const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
      button(rowsOf(fixture)[0], 'down').click();
      fixture.componentInstance.disabled.set(true);
      await settle(fixture);
      expect(announce).toHaveBeenCalledTimes(1);
      now.mockReturnValue(1_001_000);
      fixture.componentInstance.disabled.set(false);
      await settle(fixture);
      (document.activeElement as HTMLElement).blur();
      // Passato il tempo, un cambio che torna per caso all'ordine di prima non dice e non muove niente
      now.mockReturnValue(1_020_000);
      fixture.componentInstance.rows.set(ROWS);
      await settle(fixture);
      expect(announce).toHaveBeenCalledTimes(1);
      expect(document.activeElement).toBe(document.body);
    });

    it('still finds the rollback after the saving ended, if it comes soon (a re-read)', async () => {
      const fixture = await render(ByIdHost);
      const announce = vi.spyOn(TestBed.inject(LiveAnnouncer), 'announce');
      const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
      button(rowsOf(fixture)[0], 'down').click();
      fixture.componentInstance.disabled.set(true);
      await settle(fixture);
      fixture.componentInstance.disabled.set(false);
      await settle(fixture);
      // Il pulsante è spostato dal ridisegno e il focus è sul body
      (document.activeElement as HTMLElement | null)?.blur();
      now.mockReturnValue(1_005_000);
      fixture.componentInstance.rows.set(ROWS);
      await settle(fixture);
      expect(announce).toHaveBeenLastCalledWith('Alpha: not moved, position 1 of 3', 'polite');
      expect(document.activeElement).toBe(button(rowsOf(fixture)[0], 'down'));
    });

    it('finds the rollback when items goes back in the same cycle the list is enabled', async () => {
      const fixture = await render(ByIdHost);
      const announce = vi.spyOn(TestBed.inject(LiveAnnouncer), 'announce');
      button(rowsOf(fixture)[0], 'down').click();
      fixture.componentInstance.disabled.set(true);
      await settle(fixture);
      fixture.componentInstance.rows.set(ROWS);
      fixture.componentInstance.disabled.set(false);
      await settle(fixture);
      expect(announce).toHaveBeenLastCalledWith('Alpha: not moved, position 1 of 3', 'polite');
    });

    it('after a refusal with the list disabled, an unrelated change later says nothing', async () => {
      const fixture = await render(ByIdHost);
      const announce = vi.spyOn(TestBed.inject(LiveAnnouncer), 'announce');
      const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
      fixture.componentInstance.apply = false;
      button(rowsOf(fixture)[0], 'down').click();
      fixture.componentInstance.disabled.set(true);
      await settle(fixture);
      fixture.componentInstance.disabled.set(false);
      await settle(fixture);
      now.mockReturnValue(1_020_000);
      // Un cambio che per caso coincide con la proposta rifiutata, molto dopo: non è la sua
      fixture.componentInstance.rows.set([ROWS[1], ROWS[0], ROWS[2]]);
      await settle(fixture);
      expect(announce).not.toHaveBeenCalled();
    });

    it('keeps two lists on the page apart', async () => {
      const fixture = await render(TwoListsHost);
      const announce = vi.spyOn(TestBed.inject(LiveAnnouncer), 'announce');
      const host = fixture.componentInstance;
      const rowsIn = (id: string): HTMLElement[] =>
        Array.from(fixture.nativeElement.querySelectorAll(`[data-list="${id}"] .fmc-reorder-row`));
      const inA = rowsIn('a');
      const inB = rowsIn('b');
      button(inB[0], 'down').click();
      // Un clic nello stesso ciclo, ma in un'altra lista: ha il suo blocco
      button(inA[0], 'down').click();
      expect(host.eventsB.length).toBe(1);
      expect(host.eventsA.length).toBe(1);
      host.b.set([ROWS[1], ROWS[0]]);
      await settle(fixture);
      expect(announce).toHaveBeenCalledExactlyOnceWith('Alpha: position 2 of 2', 'polite');
    });

    it('does not get stuck when a reordered handler throws', async () => {
      const handleError = vi.fn();
      TestBed.configureTestingModule({
        providers: [{ provide: ErrorHandler, useValue: { handleError } }],
      });
      const fixture = await render(ByIdHost);
      fixture.componentInstance.failNext = true;
      button(rowsOf(fixture)[0], 'down').click();
      await settle(fixture);
      expect(handleError).toHaveBeenCalled();
      button(rowsOf(fixture)[0], 'down').click();
      expect(fixture.componentInstance.events.length).toBe(2);
      await settle(fixture);
      expect(names(fixture)).toEqual(['Beta', 'Alpha', 'Gamma']);
    });
  });

  describe('disabled', () => {
    it('turns off the buttons (aria-disabled), the click and the drag', async () => {
      const fixture = await render(ByIdHost);
      fixture.componentInstance.disabled.set(true);
      await settle(fixture);
      for (const row of rowsOf(fixture)) {
        expect(button(row, 'up').getAttribute('aria-disabled')).toBe('true');
        expect(button(row, 'down').getAttribute('aria-disabled')).toBe('true');
      }
      button(rowsOf(fixture)[1], 'down').click();
      const dropList = fixture.debugElement
        .query(By.directive(CdkDropList))
        .injector.get(CdkDropList);
      expect(dropList.disabled).toBe(true);
      dropList.dropped.emit({ previousIndex: 0, currentIndex: 1 } as CdkDragDrop<unknown>);
      expect(fixture.componentInstance.events).toEqual([]);
    });

    it('turns on again', async () => {
      const fixture = await render(ByIdHost);
      fixture.componentInstance.disabled.set(true);
      await settle(fixture);
      fixture.componentInstance.disabled.set(false);
      await settle(fixture);
      button(rowsOf(fixture)[0], 'down').click();
      expect(fixture.componentInstance.events.length).toBe(1);
    });
  });

  describe('drag and drop', () => {
    const drop = (
      fixture: ComponentFixture<unknown>,
      previousIndex: number,
      currentIndex: number,
    ) =>
      fixture.debugElement
        .query(By.directive(CdkDropList))
        .injector.get(CdkDropList)
        .dropped.emit({ previousIndex, currentIndex } as CdkDragDrop<unknown>);

    it('emits the new order when a row is dropped', async () => {
      const fixture = await render(ByIdHost);
      drop(fixture, 0, 2);
      await settle(fixture);
      expect(fixture.componentInstance.events).toEqual([
        { ids: [2, 3, 1], previousIndex: 0, currentIndex: 2, id: 1 },
      ]);
      expect(names(fixture)).toEqual(['Beta', 'Gamma', 'Alpha']);
    });

    it('announces the drop and does not move the focus', async () => {
      const fixture = await render(ByIdHost);
      const announce = vi.spyOn(TestBed.inject(LiveAnnouncer), 'announce');
      // Il focus è su un campo fuori dalla tabella: dopo il rilascio non si muove
      const input = document.createElement('input');
      document.body.appendChild(input);
      input.focus();
      drop(fixture, 2, 0);
      await settle(fixture);
      expect(announce).toHaveBeenCalledExactlyOnceWith('Gamma: position 1 of 3', 'polite');
      expect(document.activeElement).toBe(input);
      input.remove();
    });

    it('takes the dragged row from the event item, not from the index', async () => {
      const fixture = await render(ByIdHost);
      const [alpha] = rowsOf(fixture);
      // Indice di partenza sbagliato di proposito: vale la riga trascinata
      fixture.debugElement
        .query(By.directive(CdkDropList))
        .injector.get(CdkDropList)
        .dropped.emit({
          previousIndex: 2,
          currentIndex: 1,
          item: { element: { nativeElement: alpha } },
        } as unknown as CdkDragDrop<unknown>);
      expect(fixture.componentInstance.events).toEqual([
        { ids: [2, 1, 3], previousIndex: 0, currentIndex: 1, id: 1 },
      ]);
    });

    it('copies the cell widths to the preview when the drag starts', async () => {
      const fixture = await render(ByIdHost);
      const [first, second] = rowsOf(fixture);
      // jsdom non ha layout: un segnaposto con celle larghe 120 e 80 e un'anteprima di due celle
      second.classList.add('cdk-drag-placeholder');
      const widths = [120, 80];
      Array.from(second.children).forEach((cell, index) => {
        vi.spyOn(cell, 'getBoundingClientRect').mockReturnValue({
          width: widths[index],
        } as DOMRect);
      });
      const preview = document.createElement('tr');
      preview.className = 'fmc-reorder-preview';
      preview.append(document.createElement('td'), document.createElement('td'));
      first.parentElement!.appendChild(preview);
      const drag = fixture.debugElement.queryAll(By.directive(CdkDrag))[0].injector.get(CdkDrag);
      drag.started.emit({ source: drag, event: new Event('mousedown') } as never);
      expect((preview.children[0] as HTMLElement).style.width).toBe('120px');
      expect((preview.children[1] as HTMLElement).style.width).toBe('80px');
      expect(preview.getAttribute('aria-hidden')).toBe('true');
    });

    it('ignores a drop in the same place', async () => {
      const fixture = await render(ByIdHost);
      drop(fixture, 1, 1);
      expect(fixture.componentInstance.events).toEqual([]);
    });

    it('lets the project keep the old order (nothing is saved by the library)', async () => {
      const fixture = await render(ByIdHost);
      fixture.componentInstance.apply = false;
      drop(fixture, 0, 1);
      await settle(fixture);
      expect(fixture.componentInstance.events.length).toBe(1);
      expect(names(fixture)).toEqual(['Alpha', 'Beta', 'Gamma']);
    });
  });

  describe('texts', () => {
    it('are replaced with the FMC_REORDER_TEXTS token', async () => {
      TestBed.configureTestingModule({
        providers: [
          {
            provide: FMC_REORDER_TEXTS,
            useValue: {
              ...FMC_REORDER_TEXTS_EN,
              moveUp: 'Sposta su: {name}',
              moveDown: 'Sposta giù: {name}',
              moved: '{name}: posizione {position} di {total}',
              notMoved: '{name}: non spostata, posizione {position} di {total}',
            },
          },
        ],
      });
      const fixture = await render(ByIdHost);
      const announce = vi.spyOn(TestBed.inject(LiveAnnouncer), 'announce');
      const first = rowsOf(fixture)[0];
      expect(button(first, 'up').getAttribute('aria-label')).toBe('Sposta su: Alpha');
      expect(button(first, 'down').getAttribute('aria-label')).toBe('Sposta giù: Alpha');
      button(first, 'down').click();
      await settle(fixture);
      expect(announce).toHaveBeenCalledWith('Alpha: posizione 2 di 3', 'polite');
      fixture.componentInstance.rows.set(ROWS);
      await settle(fixture);
      expect(announce).toHaveBeenLastCalledWith('Alpha: non spostata, posizione 1 di 3', 'polite');
    });
  });

  describe('catalog section', () => {
    it('shows a table of five reorderable rows', async () => {
      const fixture = await render(FmcReorderCatalog);
      expect(rowsOf(fixture).length).toBe(5);
      button(rowsOf(fixture)[0], 'down').click();
      await settle(fixture);
      expect(rowsOf(fixture)[1].textContent).toContain('Alpha');
    });
  });
});
