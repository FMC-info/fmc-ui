import { FmcLogDetail, type FmcLogDetailData } from '@fmc/ui/log';
import type { Scenario } from '../scenario';

// Log data is marked: the backend already wrote it; the changes table titles come from tokens.

const FULL: FmcLogDetailData = {
  action: '‹Update›',
  info: '‹Changed the address›',
  changes: [
    { field: 'street', label: '‹Street›', old: '‹Via Roma›', new: '‹Via Rosa›' },
    // Without a label the field name is shown, which is backend data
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
