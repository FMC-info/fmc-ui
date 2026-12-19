import { registerLocaleData } from '@angular/common';
import localeIt from '@angular/common/locales/it';
import {
  fmcBadgeOf,
  fmcDocLabel,
  fmcFormatCell,
  fmcFormatTime,
  fmcIconClass,
  fmcToNumber,
} from './cell-values';
import { FMC_TABLE_TEXTS_EN } from '@fmc/ui/texts';
import { FMC_TABLE_FORMATS_DEFAULT, fmcTableFormat } from './table-format';
import type { FmcColumn } from './table-types';

registerLocaleData(localeIt);

const context = { locale: 'it', formats: FMC_TABLE_FORMATS_DEFAULT };
const text = (column: FmcColumn, value: unknown): string =>
  fmcFormatCell(column, { v: value }, context);

describe('fmcFormatCell with the Italian locale', () => {
  it('writes numbers with the thousands and decimal separators of the locale', () => {
    expect(text({ key: 'v', label: '', type: 'number' }, 1234567.891)).toBe('1.234.567,89');
    expect(text({ key: 'v', label: '', type: 'number', digits: '1.2-2' }, 5)).toBe('5,00');
  });

  it('reads a number from the string a decimal field arrives as', () => {
    expect(text({ key: 'v', label: '', type: 'number' }, '1500.5')).toBe('1.500,5');
  });

  it('writes money with the euro, in the format of the locale', () => {
    // Il separatore tra cifre e simbolo è uno spazio che non va a capo
    const money = text({ key: 'v', label: '', type: 'money' }, '1234.5').replace(/\s/g, ' ');
    expect(money).toBe('1.234,50 €');
    expect(text({ key: 'v', label: '', type: 'money' }, 0).replace(/\s/g, ' ')).toBe('0,00 €');
    expect(
      text({ key: 'v', label: '', type: 'money', currency: 'USD' }, 3).replace(/\s/g, ' '),
    ).toBe('3,00 $');
  });

  it('writes dates, times and months with the formats of the table', () => {
    expect(text({ key: 'v', label: '', type: 'date' }, '2026-03-05')).toBe('05/03/2026');
    expect(text({ key: 'v', label: '', type: 'datetime' }, '2026-03-05T09:07:00')).toBe(
      '05/03/2026 09:07',
    );
    expect(text({ key: 'v', label: '', type: 'datetimestack' }, '2026-03-05T09:07:00')).toBe(
      '05/03/2026',
    );
    expect(text({ key: 'v', label: '', type: 'month' }, '2026-03-05')).toBe('mar 2026');
    expect(fmcFormatTime({ key: 'v', label: '' }, { v: '2026-03-05T09:07:00' }, context)).toBe(
      '09:07',
    );
  });

  it('lets a column choose its own date format', () => {
    expect(
      text({ key: 'v', label: '', type: 'date', dateFormat: 'yyyy-MM-dd' }, '2026-03-05'),
    ).toBe('2026-03-05');
  });

  it('leaves the cell empty for an empty or unreadable value, never throws', () => {
    for (const type of ['number', 'money', 'date', 'datetime', 'month', 'text'] as const) {
      expect(text({ key: 'v', label: '', type }, null), type).toBe('');
      expect(text({ key: 'v', label: '', type }, undefined), type).toBe('');
      expect(text({ key: 'v', label: '', type }, ''), type).toBe('');
    }
    expect(text({ key: 'v', label: '', type: 'date' }, 'not a date')).toBe('');
    expect(text({ key: 'v', label: '', type: 'number' }, 'abc')).toBe('');
  });

  it('writes plain text as it is, zero included', () => {
    expect(text({ key: 'v', label: '' }, 'Rossi')).toBe('Rossi');
    expect(text({ key: 'v', label: '' }, 0)).toBe('0');
  });

  it('uses the format() of the column over everything, with the whole row', () => {
    const column: FmcColumn<{ a: number; b: number }> = {
      key: 'a',
      label: '',
      type: 'money',
      format: (value, row) => `${String(value)}+${row.b}`,
    };
    expect(fmcFormatCell(column, { a: 1, b: 2 }, context)).toBe('1+2');
  });

  it('reads nested fields', () => {
    expect(
      fmcFormatCell({ key: 'team.name', label: '' }, { team: { name: 'Blue' } }, context),
    ).toBe('Blue');
  });
});

describe('fmcToNumber', () => {
  it('accepts numbers and numeric strings only', () => {
    expect(fmcToNumber(3)).toBe(3);
    expect(fmcToNumber(' 3.5 ')).toBe(3.5);
    expect(fmcToNumber('')).toBeNull();
    expect(fmcToNumber(null)).toBeNull();
    expect(fmcToNumber(true)).toBeNull();
    expect(fmcToNumber('x')).toBeNull();
    expect(fmcToNumber(NaN)).toBeNull();
  });
});

describe('fmcBadgeOf', () => {
  const states = { P: 'warning', C: 'success' } as const;

  it('looks the code up in states and reads the text from labelKey', () => {
    const column: FmcColumn = { key: 'status', label: '', type: 'state', states, labelKey: 'text' };
    expect(fmcBadgeOf(column, { status: 'P', text: 'Pending' }, FMC_TABLE_TEXTS_EN)).toEqual({
      label: 'Pending',
      variant: 'warning',
    });
  });

  it('shows the code and a neutral colour for an unknown code', () => {
    const column: FmcColumn = { key: 'status', label: '', type: 'state', states };
    expect(fmcBadgeOf(column, { status: 'Z' }, FMC_TABLE_TEXTS_EN)).toEqual({
      label: 'Z',
      variant: 'neutral',
    });
  });

  it('reads the code of the badge under a date from stateKey', () => {
    const column: FmcColumn = {
      key: 'at',
      label: '',
      type: 'datetimestack',
      stateKey: 's',
      states,
    };
    expect(fmcBadgeOf(column, { at: 'x', s: 'C' }, FMC_TABLE_TEXTS_EN).variant).toBe('success');
  });

  it('is green for true and neutral for false in a yes/no badge, with its own texts', () => {
    const column: FmcColumn = { key: 'ok', label: '', type: 'badge' };
    expect(fmcBadgeOf(column, { ok: true }, FMC_TABLE_TEXTS_EN)).toEqual({
      label: 'Yes',
      variant: 'success',
    });
    expect(fmcBadgeOf(column, { ok: 0 }, FMC_TABLE_TEXTS_EN)).toEqual({
      label: 'No',
      variant: 'neutral',
    });
    expect(
      fmcBadgeOf(
        { ...column, trueLabel: 'Sì', falseLabel: 'No grazie', falseVariant: 'error' },
        { ok: false },
        FMC_TABLE_TEXTS_EN,
      ),
    ).toEqual({ label: 'No grazie', variant: 'error' });
  });
});

describe('small helpers', () => {
  it('builds a Bootstrap Icons class from a name, with or without bi-', () => {
    expect(fmcIconClass('pencil')).toBe('bi bi-pencil');
    expect(fmcIconClass('bi-file-pdf')).toBe('bi bi-file-pdf');
  });

  it('never lets a value become any class: an invalid name is a dash', () => {
    expect(fmcIconClass('x" onclick="y')).toBe('bi bi-dash');
    expect(fmcIconClass('')).toBe('bi bi-dash');
    expect(fmcIconClass(null)).toBe('bi bi-dash');
  });

  it('names a document by title, file name or id, then by the fallback', () => {
    expect(fmcDocLabel({ title: 'CU 2025', filename: 'a.pdf' }, 'Open')).toBe('CU 2025');
    expect(fmcDocLabel({ filename: 'a.pdf' }, 'Open')).toBe('a.pdf');
    expect(fmcDocLabel({ id: 7 }, 'Open')).toBe('7');
    expect(fmcDocLabel({}, 'Open')).toBe('Open');
    expect(fmcDocLabel('https://x/y.pdf', 'Open')).toBe('https://x/y.pdf');
  });

  it('fills the placeholders of a text, and leaves unknown ones', () => {
    expect(fmcTableFormat('Select row {name}', { name: 'Rossi' })).toBe('Select row Rossi');
    expect(fmcTableFormat('{a} {b}', { a: 1 })).toBe('1 {b}');
  });
});
