import { TestBed } from '@angular/core/testing';
import {
  fmcAddDays,
  fmcAddMonths,
  fmcClampDay,
  fmcDatePattern,
  fmcDayOf,
  fmcDaysInMonth,
  fmcFirstWeekday,
  fmcFullDate,
  fmcMonthTitle,
  fmcMonthWeeks,
  fmcReadDate,
  fmcReadDateTime,
  fmcReadMonth,
  fmcWeekday,
  fmcWeekdayNames,
  fmcWriteDate,
  fmcWriteDateTime,
  fmcWriteMonth,
} from './date-text';
import { fmcMonthRange, yearRange } from './date-parts';
import { FMC_TODAY } from '@fmc/ui/texts';

const IT = fmcDatePattern('it');
const US = fmcDatePattern('en-US');
const DE = fmcDatePattern('de');

const valid = (iso: string) => ({ kind: 'valid', iso });

describe('date text: the numeric format of the language', () => {
  it('takes order and separator from the language', () => {
    expect(IT).toEqual({ order: ['day', 'month', 'year'], separator: '/' });
    expect(US).toEqual({ order: ['month', 'day', 'year'], separator: '/' });
    expect(DE).toEqual({ order: ['day', 'month', 'year'], separator: '.' });
    expect(fmcDatePattern('ja').order).toEqual(['year', 'month', 'day']);
  });

  it('writes day and month with two digits and the year with four', () => {
    expect(fmcWriteDate('2026-02-01', IT)).toBe('01/02/2026');
    expect(fmcWriteDate('2026-02-01', US)).toBe('02/01/2026');
    expect(fmcWriteDate('2026-02-01', DE)).toBe('01.02.2026');
    expect(fmcWriteDate('0987-02-01', IT)).toBe('01/02/0987');
  });

  it('writes the date of an ISO with a time, and nothing for what is not an ISO date', () => {
    expect(fmcWriteDate('2026-03-05T23:59', IT)).toBe('05/03/2026');
    for (const value of [null, undefined, '', '2026-03', 'nonsense', '2026-3-5']) {
      expect(fmcWriteDate(value, IT), String(value)).toBe('');
    }
  });

  it('reads the same text differently in two languages', () => {
    expect(fmcReadDate('1/2/2026', IT)).toEqual(valid('2026-02-01'));
    expect(fmcReadDate('1/2/2026', US)).toEqual(valid('2026-01-02'));
    expect(fmcReadDate('1.2.2026', DE)).toEqual(valid('2026-02-01'));
  });

  it('accepts other separators, spaces and eight digits in a row', () => {
    for (const text of ['05-03-2026', '05.03.2026', '5 3 2026', ' 05 / 03 / 2026 ', '05032026']) {
      expect(fmcReadDate(text, IT), text).toEqual(valid('2026-03-05'));
    }
    expect(fmcReadDate('03052026', US)).toEqual(valid('2026-03-05'));
    expect(fmcReadDate('05.03.2026.', DE)).toEqual(valid('2026-03-05'));
  });

  it('accepts a pasted ISO date, in every language', () => {
    for (const pattern of [IT, US, DE]) {
      expect(fmcReadDate('2026-03-05', pattern)).toEqual(valid('2026-03-05'));
      expect(fmcReadDate('2026-03-05T10:30:00', pattern)).toEqual(valid('2026-03-05'));
    }
  });

  it('refuses a pasted ISO with a zone: its written day may not be the local one', () => {
    for (const text of ['2026-03-05T23:30Z', '2026-03-05T10:30:00+01:00']) {
      expect(fmcReadDate(text, IT), text).toEqual({ kind: 'incomplete' });
      expect(fmcReadMonth(text, IT), text).toEqual({ kind: 'incomplete' });
    }
  });

  it('tells empty, unfinished, two-digit year and impossible date apart', () => {
    expect(fmcReadDate('', IT)).toEqual({ kind: 'empty' });
    expect(fmcReadDate('   ', IT)).toEqual({ kind: 'empty' });
    for (const text of ['1', '12/', '12/03', '12/03/202', '123/1/2026', 'tomorrow', '1/2/3/4']) {
      expect(fmcReadDate(text, IT), text).toEqual({ kind: 'incomplete' });
    }
    for (const text of ['1/2/26', '01/02/26', '010226']) {
      expect(fmcReadDate(text, IT), text).toEqual({ kind: 'short-year' });
    }
    for (const text of ['31/02/2026', '31/04/2026', '0/1/2026', '1/13/2026', '1/1/0000']) {
      expect(fmcReadDate(text, IT), text).toEqual({ kind: 'no-such-date' });
    }
  });

  it('knows the 29th of February of leap years only', () => {
    expect(fmcReadDate('29/02/2028', IT)).toEqual(valid('2028-02-29'));
    expect(fmcReadDate('29/02/2000', IT)).toEqual(valid('2000-02-29'));
    expect(fmcReadDate('29/02/2026', IT)).toEqual({ kind: 'no-such-date' });
    expect(fmcReadDate('29/02/1900', IT)).toEqual({ kind: 'no-such-date' });
  });
});

describe('date text: days, months and weeks', () => {
  it('adds days across months and years', () => {
    expect(fmcAddDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(fmcAddDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(fmcAddDays('2026-03-29', 7)).toBe('2026-04-05');
  });

  it('adds months keeping the day, or the last one of the month', () => {
    expect(fmcAddMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(fmcAddMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(fmcAddMonths('2026-03-31', -1)).toBe('2026-02-28');
    expect(fmcAddMonths('2028-02-29', 12)).toBe('2029-02-28');
    expect(fmcAddMonths('2026-11-15', 3)).toBe('2027-02-15');
    expect(fmcDaysInMonth(2026, 2)).toBe(28);
    expect(fmcDaysInMonth(2028, 2)).toBe(29);
  });

  it('stays within the years that have four digits', () => {
    expect(fmcAddDays('9999-12-31', 1)).toBe('9999-12-31');
    expect(fmcAddMonths('0001-01-01', -1)).toBe('0001-01-01');
  });

  it('clamps a day to the limits', () => {
    expect(fmcClampDay('2026-01-01', '2026-03-10', null)).toBe('2026-03-10');
    expect(fmcClampDay('2026-12-01', null, '2026-03-20')).toBe('2026-03-20');
    expect(fmcClampDay('2026-03-15', '2026-03-10', '2026-03-20')).toBe('2026-03-15');
  });

  it('numbers the weekdays from Monday', () => {
    expect(fmcWeekday('2026-03-02')).toBe(1);
    expect(fmcWeekday('2026-03-01')).toBe(7);
  });

  it('starts the week on Monday in Italian and on Sunday in American English', () => {
    expect(fmcFirstWeekday('it')).toBe(1);
    expect(fmcFirstWeekday('it-IT')).toBe(1);
    expect(fmcFirstWeekday('en-US')).toBe(7);
    expect(fmcFirstWeekday('de')).toBe(1);
    expect(fmcFirstWeekday('not a locale')).toBe(1);
  });

  it('has the same first day without the week information of the browser', () => {
    const proto = Intl.Locale.prototype as unknown as Record<string, unknown>;
    const saved = ['getWeekInfo', 'weekInfo'].map(
      (name) => [name, Object.getOwnPropertyDescriptor(proto, name)] as const,
    );
    try {
      for (const [name] of saved) delete proto[name];
      expect(fmcFirstWeekday('en-US')).toBe(7);
      expect(fmcFirstWeekday('en')).toBe(7);
      expect(fmcFirstWeekday('it')).toBe(1);
      expect(fmcFirstWeekday('en-GB')).toBe(1);
    } finally {
      for (const [name, descriptor] of saved) {
        if (descriptor) Object.defineProperty(proto, name, descriptor);
      }
    }
  });

  it('lays out a month that starts on a Sunday', () => {
    const weeks = fmcMonthWeeks(2026, 11, 1);
    expect(weeks).toHaveLength(6);
    expect(weeks[0]).toEqual([null, null, null, null, null, null, '2026-11-01']);
    expect(weeks[1][0]).toBe('2026-11-02');
    expect(weeks[5]).toEqual(['2026-11-30', null, null, null, null, null, null]);
    const fromSunday = fmcMonthWeeks(2026, 11, 7);
    expect(fromSunday).toHaveLength(5);
    expect(fromSunday[0][0]).toBe('2026-11-01');
    expect(fromSunday[4][1]).toBe('2026-11-30');
  });

  it('takes the names of days and months from the language', () => {
    const italian = fmcWeekdayNames('it', 1);
    expect(italian).toHaveLength(7);
    expect(italian[0]).toEqual({ short: 'lun', long: 'lunedì' });
    expect(italian[6].long).toBe('domenica');
    expect(fmcWeekdayNames('en-US', 7)[0]).toEqual({ short: 'Sun', long: 'Sunday' });
    expect(fmcMonthTitle('it', '2026-03-05')).toBe('Marzo 2026');
    expect(fmcMonthTitle('en-US', '2026-12-31')).toBe('December 2026');
    expect(fmcFullDate('it', '2026-03-05')).toBe('giovedì 5 marzo 2026');
  });
});

describe('month and year, date and time', () => {
  it('writes them in the order and with the separator of the language', () => {
    expect(fmcWriteMonth('2026-03', IT)).toBe('03/2026');
    expect(fmcWriteMonth('2026-03-15', DE)).toBe('03.2026');
    expect(fmcWriteMonth('2026-03', fmcDatePattern('ja'))).toBe('2026/03');
    expect(fmcWriteDateTime('2026-03-05T09:30:00+01:00', US)).toBe('03/05/2026 09:30');
    expect(fmcWriteDateTime('2026-03-05', IT)).toBe('05/03/2026');
    expect(fmcWriteMonth('nonsense', IT)).toBe('');
    expect(fmcWriteDateTime(null, IT)).toBe('');
  });

  it('reads a month, also six digits in the order of the language', () => {
    expect(fmcReadMonth('3/2026', IT)).toEqual(valid('2026-03'));
    expect(fmcReadMonth('202603', fmcDatePattern('ja'))).toEqual(valid('2026-03'));
    expect(fmcReadMonth('2026.3', DE)).toEqual(valid('2026-03'));
    expect(fmcReadMonth('26/3', fmcDatePattern('ja'))).toEqual({ kind: 'short-year' });
    expect(fmcReadMonth('5/3/2026', IT)).toEqual({ kind: 'incomplete' });
    expect(fmcReadMonth('0/2026', IT)).toEqual({ kind: 'no-such-date' });
  });

  it('reads a time only after a whole day, and never makes one up', () => {
    expect(fmcReadDateTime('01.02.2026 14.30', DE)).toEqual(valid('2026-02-01T14:30'));
    expect(fmcReadDateTime('1 2 2026 9:05', IT)).toEqual(valid('2026-02-01T09:05'));
    expect(fmcReadDateTime('020120261430', US)).toEqual(valid('2026-02-01T14:30'));
    expect(fmcReadDateTime('1/2/2026', IT)).toEqual({ kind: 'no-time', day: '2026-02-01' });
    expect(fmcReadDateTime('1 2 2026 14', IT)).toEqual({ kind: 'no-time', day: '2026-02-01' });
    expect(fmcReadDateTime('1/2/2026 24:00', IT)).toEqual({
      kind: 'no-such-time',
      day: '2026-02-01',
    });
    expect(fmcReadDateTime('14:30', IT)).toEqual({ kind: 'incomplete' });
    expect(fmcReadDateTime('  ', IT)).toEqual({ kind: 'empty' });
  });

  it('gives the months and the years that can be chosen', () => {
    const span = { before: 2, after: 2 };
    expect(fmcMonthRange(null, null, span, 2026)).toEqual({ min: '2024-01', max: '2028-12' });
    expect(fmcMonthRange('2015-06-10', 2030, span, 2026)).toEqual({
      min: '2015-06',
      max: '2030-12',
    });
    // A limit beyond the years around today moves the other side with it
    expect(fmcMonthRange('2040', null, span, 2026)).toEqual({ min: '2040-01', max: '2042-12' });
    expect(fmcMonthRange(null, '2001-03', span, 2026)).toEqual({ min: '1999-01', max: '2001-03' });
    expect(yearRange(null, null, new Date(2026, 5, 1), span)).toEqual([
      2028, 2027, 2026, 2025, 2024,
    ]);
  });
});

describe('FMC_TODAY', () => {
  afterEach(() => vi.useRealTimers());

  it('is the local day of the browser, also late in the evening', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 2, 5, 23, 45));
    expect(TestBed.inject(FMC_TODAY)()).toBe('2026-03-05');
    vi.setSystemTime(new Date(2026, 2, 6, 0, 15));
    expect(TestBed.inject(FMC_TODAY)()).toBe('2026-03-06');
    expect(fmcDayOf(new Date(2026, 0, 1))).toBe('2026-01-01');
  });
});
