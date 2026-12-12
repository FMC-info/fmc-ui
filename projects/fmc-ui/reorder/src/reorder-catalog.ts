import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { FmcReorderButtons, FmcReorderEvent, FmcReorderList, FmcReorderRow } from './reorder';

/**
 * Sezione «Row reorder» della pagina-catalogo (S11). Sta qui e non in `@fmc/ui/catalog` perché
 * il riordino ha bisogno del CDK, peer facoltativa: il catalogo non lo importa, così un progetto
 * che non usa il riordino non deve installarlo. Chi lo usa mette la sezione nello slot:
 *
 *   <fmc-catalog><fmc-reorder-catalog fmcCatalogReorder /></fmc-catalog>
 *
 * Testi in inglese senza traduzione, come il resto del catalogo; classi della pagina-catalogo.
 */
@Component({
  selector: 'fmc-reorder-catalog',
  imports: [FmcReorderList, FmcReorderRow, FmcReorderButtons],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: block' },
  template: `
    <section aria-labelledby="fmc-catalog-reorder">
      <h2 id="fmc-catalog-reorder">Row reorder (&#64;fmc/ui/reorder)</h2>
      <p>
        Drag the handle, or use the buttons: up and down on the first and last row are marked
        <code>aria-disabled</code> but stay in the tab order, so the keyboard focus is never lost.
      </p>
      <div class="fmc-catalog-table">
        <table>
          <thead>
            <tr>
              <th scope="col">Order</th>
              <th scope="col">Customer</th>
              <th scope="col">City</th>
            </tr>
          </thead>
          <tbody fmcReorderList [items]="items()" (reordered)="reorder($event)">
            @for (row of rows(); track row.id) {
              <tr [fmcReorderRow]="row.id">
                <td><fmc-reorder-buttons /></td>
                <td>{{ row.name }}</td>
                <td>{{ row.city }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
})
export class FmcReorderCatalog {
  protected readonly rows = signal([
    { id: 1, name: 'Alpha S.r.l.', city: 'Milano' },
    { id: 2, name: 'Beta S.p.A.', city: 'Monza' },
    { id: 3, name: 'Gamma S.n.c.', city: 'Varese' },
    { id: 4, name: 'Delta S.r.l.', city: 'Como' },
    { id: 5, name: 'Epsilon S.a.s.', city: 'Lecco' },
  ]);
  protected readonly items = computed(() =>
    this.rows().map((row) => ({ id: row.id, name: row.name })),
  );

  protected reorder(event: FmcReorderEvent): void {
    const byId = new Map(this.rows().map((row) => [row.id, row]));
    this.rows.set(event.ids.map((id) => byId.get(id as number)!));
  }
}
