import {
  FMC_COLUMN_DEFAULT_MIN_WIDTH,
  FMC_COLUMN_MIN_WIDTH,
  fmcActionState,
  fmcIsRowToggleClick,
  fmcTableMinWidth,
} from './table-logic';
import { fmcResolve } from './cell-values';
import type { FmcColumnType } from './table-types';

describe('fmcTableMinWidth', () => {
  it('adds the minimum width of each column by its type, text by default', () => {
    expect(fmcTableMinWidth([])).toBe(0);
    expect(fmcTableMinWidth([{}])).toBe(FMC_COLUMN_MIN_WIDTH.text);
    expect(fmcTableMinWidth([{ type: 'date' }, { type: 'state' }, { type: 'text' }])).toBe(
      FMC_COLUMN_MIN_WIDTH.date + FMC_COLUMN_MIN_WIDTH.state + FMC_COLUMN_MIN_WIDTH.text,
    );
  });

  it('has a minimum for every type of column', () => {
    const types = Object.keys(FMC_COLUMN_MIN_WIDTH) as FmcColumnType[];
    expect(types.length).toBe(16);
    expect(types.every((type) => FMC_COLUMN_MIN_WIDTH[type] > 0)).toBe(true);
  });

  it('prefers the width a column asks for, and falls back for an unknown type', () => {
    expect(fmcTableMinWidth([{ type: 'text', minWidth: 300 }])).toBe(300);
    expect(fmcTableMinWidth([{ type: 'nope' as FmcColumnType }])).toBe(
      FMC_COLUMN_DEFAULT_MIN_WIDTH,
    );
  });

  it('adds the service columns only when they exist', () => {
    const base = fmcTableMinWidth([{ type: 'text' }]);
    expect(fmcTableMinWidth([{ type: 'text' }], { actions: 2 })).toBe(base + 2 * 40 + 16);
    expect(fmcTableMinWidth([{ type: 'text' }], { actions: 0 })).toBe(base);
    expect(fmcTableMinWidth([{ type: 'text' }], { expander: true })).toBe(base + 44);
    expect(fmcTableMinWidth([{ type: 'text' }], { selectable: true })).toBe(base + 44);
    expect(fmcTableMinWidth([{ type: 'text' }], { leading: true })).toBe(base + 64);
  });
});

describe('fmcResolve', () => {
  const row = { id: 1, team: { name: 'Blue', lead: null }, tags: ['a'] };

  it('reads a field, with the dot for nested ones', () => {
    expect(fmcResolve(row, 'id')).toBe(1);
    expect(fmcResolve(row, 'team.name')).toBe('Blue');
    expect(fmcResolve(row, 'tags')).toEqual(['a']);
  });

  it('gives nothing, and never throws, when a step is missing', () => {
    expect(fmcResolve(row, 'nope')).toBeUndefined();
    expect(fmcResolve(row, 'team.lead.name')).toBeNull();
    expect(fmcResolve(row, 'nope.deeper.still')).toBeUndefined();
  });
});

describe('fmcActionState', () => {
  const row = { id: 1, sent: true };

  it('is visible and enabled without conditions', () => {
    expect(fmcActionState({}, row)).toEqual({ visible: true, disabled: false, reason: null });
  });

  it('is hidden when visible() says no', () => {
    expect(fmcActionState({ visible: () => false }, row).visible).toBe(false);
  });

  it('is disabled exactly when it has a reason, and keeps the reason', () => {
    const state = fmcActionState({ disabledReason: (r) => (r.sent ? 'Already sent' : null) }, row);
    expect(state).toEqual({ visible: true, disabled: true, reason: 'Already sent' });
    expect(fmcActionState({ disabledReason: () => null }, row).disabled).toBe(false);
  });

  it('never disables without a reason: an empty text is no reason', () => {
    expect(fmcActionState({ disabledReason: () => '' }, row).disabled).toBe(false);
    expect(fmcActionState({ disabledReason: () => '   ' }, row)).toEqual({
      visible: true,
      disabled: false,
      reason: null,
    });
  });

  it('does not ask for a reason of a hidden action', () => {
    const reason = vi.fn(() => 'x');
    fmcActionState({ visible: () => false, disabledReason: reason }, row);
    expect(reason).not.toHaveBeenCalled();
  });
});

describe('fmcIsRowToggleClick', () => {
  let row: HTMLTableRowElement;

  function cell(html: string): HTMLElement {
    document.body.innerHTML = `<table><tbody><tr id="row">${html}</tr></tbody></table>`;
    row = document.getElementById('row') as HTMLTableRowElement;
    return row;
  }

  const target = (selector: string) => row.querySelector(selector) as HTMLElement;

  it('opens the row from a plain cell', () => {
    cell('<td id="plain">Text <span id="inner">more</span></td>');
    expect(fmcIsRowToggleClick(target('#plain'), row)).toBe(true);
    expect(fmcIsRowToggleClick(target('#inner'), row)).toBe(true);
    expect(fmcIsRowToggleClick(row, row)).toBe(true);
  });

  it('does not open it from links, buttons, fields, labels and what is inside them', () => {
    cell(`<td>
      <a id="link" href="/x"><b id="inlink">x</b></a>
      <button id="button"><i id="icon"></i></button>
      <input id="input" type="checkbox" />
      <select id="select"></select>
      <textarea id="area"></textarea>
      <label id="label">l</label>
      <span id="role" role="button">r</span>
      <span id="optout" data-fmc-no-toggle>o</span>
    </td>`);
    for (const id of [
      'link',
      'inlink',
      'button',
      'icon',
      'input',
      'select',
      'area',
      'label',
      'role',
      'optout',
    ]) {
      expect(fmcIsRowToggleClick(target('#' + id), row), id).toBe(false);
    }
  });

  it('opens it from an anchor without href, which is not a link', () => {
    cell('<td><a id="anchor">no href</a></td>');
    expect(fmcIsRowToggleClick(target('#anchor'), row)).toBe(true);
  });

  it('does not open it from the cells of the actions and of the selection, padding included', () => {
    cell(
      '<td class="fmc-table-actions" id="actions"></td><td class="fmc-table-select" id="sel"></td>',
    );
    expect(fmcIsRowToggleClick(target('#actions'), row)).toBe(false);
    expect(fmcIsRowToggleClick(target('#sel'), row)).toBe(false);
  });

  it('ignores an interactive ancestor outside the row (a table inside a link)', () => {
    document.body.innerHTML =
      '<a href="/x"><table><tbody><tr id="row"><td id="plain">x</td></tr></tbody></table></a>';
    row = document.getElementById('row') as HTMLTableRowElement;
    expect(fmcIsRowToggleClick(target('#plain'), row)).toBe(true);
    // Senza il confine, quel link vale
    expect(fmcIsRowToggleClick(target('#plain'))).toBe(false);
  });

  it('does nothing without a target', () => {
    expect(fmcIsRowToggleClick(null)).toBe(false);
  });

  it('reads a text node through its parent', () => {
    cell('<td id="plain">Text</td>');
    expect(fmcIsRowToggleClick(target('#plain').firstChild, row)).toBe(true);
  });
});
