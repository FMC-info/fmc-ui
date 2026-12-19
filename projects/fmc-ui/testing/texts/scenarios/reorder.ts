import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import {
  FmcReorderButtons,
  FmcReorderList,
  FmcReorderRow,
  type FmcReorderEvent,
  type FmcReorderItem,
} from '@fmc/ui/reorder';
import type { Scenario } from '../scenario';
import { mustAll } from './helpers';

@Component({
  imports: [FmcReorderList, FmcReorderRow, FmcReorderButtons],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <table>
      <tbody
        fmcReorderList
        [items]="rows()"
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
class ReorderHost {
  // La terza riga non ha un nome: si legge il suo numero
  readonly rows = signal<FmcReorderItem[]>([
    { id: 1, name: '‹Alpha›' },
    { id: 2, name: '‹Beta›' },
    { id: 3, name: '' },
  ]);
  readonly disabled = signal(false);

  // Il progetto applica subito l'ordine proposto
  onReordered(event: FmcReorderEvent): void {
    const byId = new Map(this.rows().map((row) => [row.id, row]));
    this.rows.set(event.ids.map((id) => byId.get(id)!));
  }
}

const reorderButtons: Scenario = {
  component: 'FmcReorderButtons',
  async run(ctx) {
    const fixture = await ctx.mount(ReorderHost);
    const root = fixture.nativeElement as HTMLElement;
    const host = fixture.componentInstance;
    await ctx.check('rows with their buttons');

    // L'annuncio ai lettori di schermo arriva dopo un attimo (LiveAnnouncer)
    mustAll<HTMLButtonElement>(root, '.fmc-reorder-button')[3].click();
    await ctx.settle();
    await ctx.wait(150);
    await ctx.check('a row moved: announced');

    // Il salvataggio fallisce: il progetto rimette l'ordine di prima
    const before = host.rows();
    mustAll<HTMLButtonElement>(root, '.fmc-reorder-button')[1].click();
    await ctx.settle();
    host.rows.set(before);
    await ctx.settle();
    await ctx.wait(150);
    await ctx.check('the order was put back: announced');

    host.disabled.set(true);
    await ctx.check('disabled while saving');
  },
};

export const reorderScenarios: readonly Scenario[] = [reorderButtons];
