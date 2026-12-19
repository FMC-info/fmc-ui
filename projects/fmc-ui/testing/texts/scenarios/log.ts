import { FmcLogDetail, type FmcLogDetailData } from '@fmc/ui/log';
import type { Scenario } from '../scenario';

// I dati del log sono marcati: arrivano già scritti dal backend. I titoli della tabella delle
// modifiche sono del componente (dei token).

const FULL: FmcLogDetailData = {
  action: '‹Update›',
  info: '‹Changed the address›',
  changes: [
    { field: 'street', label: '‹Street›', old: '‹Via Roma›', new: '‹Via Rosa›' },
    // Senza etichetta si legge il nome del campo, che è un dato del backend
    { field: '‹note›', old: null, new: '‹Added›' },
    { field: 'vat', label: '‹VAT›', old: '‹1›', new: '' },
  ],
  data: { '‹key›': '‹value›', '‹other›': { '‹a›': 1 } },
};

const logDetail: Scenario = {
  component: 'FmcLogDetail',
  async run(ctx) {
    const fixture = await ctx.mount(FmcLogDetail, {
      detail: FULL,
      type: 'I',
      message: '‹Message›',
    });
    await ctx.check('action, info, changes and data');

    fixture.componentRef.setInput('detail', { changes: FULL.changes });
    fixture.componentRef.setInput('type', 'E');
    fixture.componentRef.setInput('message', null);
    await ctx.check('changes only');

    fixture.componentRef.setInput('detail', { action: '‹Login›' });
    fixture.componentRef.setInput('type', 'W');
    await ctx.check('action only');

    fixture.componentRef.setInput('detail', {});
    await ctx.check('nothing to show');
  },
};

export const logScenarios: readonly Scenario[] = [logDetail];
