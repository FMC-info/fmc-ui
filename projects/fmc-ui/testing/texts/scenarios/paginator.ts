import { FmcPaginator } from '@fmc/ui/paginator';
import type { Scenario } from '../scenario';
import { must } from './helpers';

// Nessun input di testo: etichette e resoconto sono quelli del componente (dei token).

const paginator: Scenario = {
  component: 'FmcPaginator',
  async run(ctx) {
    const fixture = await ctx.mount(FmcPaginator, { page: 1, pageSize: 25, total: 60 });
    await ctx.check('few pages, first page, no choice of rows');

    fixture.componentRef.setInput('pageSizeOptions', [25, 50, 100]);
    fixture.componentRef.setInput('total', 600);
    fixture.componentRef.setInput('page', 4);
    await ctx.check('many pages, with the page jump and the rows per page');

    // Pagina fuori da 1…ultima, poi vuota: l'errore sotto il campo
    const root = fixture.nativeElement as HTMLElement;
    const field = root.querySelector<HTMLInputElement>('.fmc-paginator-goto-input');
    const jump = root.querySelector<HTMLButtonElement>('.fmc-paginator-goto-button');
    if (!field || !jump) throw new Error('the page jump is not drawn');
    field.value = '999';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    jump.click();
    await ctx.settle();
    must(root, '.fmc-paginator-goto-error');
    await ctx.check('page jump, out of range');

    fixture.componentRef.setInput('page', 24);
    await ctx.check('last page');
  },
};

export const paginatorScenarios: readonly Scenario[] = [paginator];
