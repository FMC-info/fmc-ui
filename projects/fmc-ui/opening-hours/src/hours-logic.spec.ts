import {
  FMC_WEEKDAYS,
  copyDay,
  copyPreset,
  crossesMidnight,
  emptyWeek,
  intervalSpan,
  isDayOpen,
  normalizeServerErrors,
  normalizeWeek,
  parseTime,
  validateWeek,
  weekdayName,
  type FmcDayHours,
  type FmcHoursError,
  type FmcWeekday,
} from './hours-logic';

const iv = (opens: string, closes: string) => ({ opens, closes });
const day = (...intervals: [string, string][]): FmcDayHours => ({
  all_day: false,
  intervals: intervals.map(([o, c]) => iv(o, c)),
});
const ALL_DAY: FmcDayHours = { all_day: true, intervals: [] };
const week = (days: Partial<Record<FmcWeekday, FmcDayHours>>) => ({ ...emptyWeek(), ...days });

describe('opening hours: value', () => {
  it('has the seven days, Monday first', () => {
    expect(FMC_WEEKDAYS[0]).toBe('monday');
    expect(FMC_WEEKDAYS).toHaveLength(7);
    expect(Object.keys(emptyWeek())).toEqual([...FMC_WEEKDAYS]);
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a string', 'x'],
    ['an empty object', {}],
  ])('reads %s as seven closed days', (_name, value) => {
    const result = normalizeWeek(value);
    expect(Object.keys(result)).toEqual([...FMC_WEEKDAYS]);
    expect(FMC_WEEKDAYS.every((d) => !isDayOpen(result[d]))).toBe(true);
  });

  it('keeps what is there and closes the missing days', () => {
    const result = normalizeWeek({
      monday: { all_day: false, intervals: [{ opens: '09:00', closes: '13:00:00' }] },
      tuesday: { all_day: true, intervals: [{ opens: '01:00', closes: '02:00' }] },
      friday: { all_day: false },
      saturday: 'x',
    });
    expect(result.monday).toEqual(day(['09:00', '13:00']));
    expect(result.tuesday).toEqual(ALL_DAY);
    expect(result.wednesday).toEqual({ all_day: false, intervals: [] });
    expect(result.friday).toEqual({ all_day: false, intervals: [] });
    expect(result.saturday).toEqual({ all_day: false, intervals: [] });
  });

  it('turns an unreadable time into an empty one, and does not touch the input', () => {
    const input = { monday: { all_day: false, intervals: [{ opens: '9', closes: '25:00' }] } };
    expect(normalizeWeek(input).monday.intervals).toEqual([iv('', '')]);
    expect(input.monday.intervals[0]).toEqual({ opens: '9', closes: '25:00' });
  });

  it('a day is open with 24 hours or with intervals', () => {
    expect(isDayOpen(ALL_DAY)).toBe(true);
    expect(isDayOpen(day(['09:00', '18:00']))).toBe(true);
    expect(isDayOpen(day())).toBe(false);
  });
});

describe('opening hours: intervals', () => {
  it.each([
    ['09:00', '18:00', { start: 540, end: 1080 }, false],
    ['22:00', '02:00', { start: 1320, end: 1560 }, true],
    ['09:00', '00:00', { start: 540, end: 1440 }, false],
    ['00:00', '08:00', { start: 0, end: 480 }, false],
    ['18:00', '09:00', { start: 1080, end: 1980 }, true],
    ['09:00', '09:00', null, false],
    ['00:00', '00:00', null, false],
    ['', '09:00', null, false],
    ['09:00', '', null, false],
  ])('%s – %s', (opens, closes, span, crosses) => {
    expect(intervalSpan(iv(opens, closes))).toEqual(span);
    expect(crossesMidnight(iv(opens, closes))).toBe(crosses);
  });

  it('reads only valid hours', () => {
    expect(parseTime('00:00')).toBe(0);
    expect(parseTime('23:59')).toBe(1439);
    expect(parseTime('24:00')).toBeNull();
    expect(parseTime('9:00')).toBeNull();
    expect(parseTime('')).toBeNull();
  });
});

describe('opening hours: checks of the plan', () => {
  const cases: [string, ReturnType<typeof week>, FmcHoursError[]][] = [
    ['no hours at all', emptyWeek(), []],
    ['a normal day', week({ monday: day(['09:00', '18:00']) }), []],
    ['two separate intervals', week({ monday: day(['09:00', '13:00'], ['14:00', '18:00']) }), []],
    [
      'intervals that touch are fine',
      week({ monday: day(['09:00', '13:00'], ['13:00', '18:00']) }),
      [],
    ],
    [
      'a missing opening time',
      week({ monday: day(['', '18:00']) }),
      [{ day: 'monday', index: 0, code: 'missing' }],
    ],
    [
      'a missing closing time',
      week({ monday: day(['09:00', '']) }),
      [{ day: 'monday', index: 0, code: 'missing' }],
    ],
    [
      'opening equal to closing',
      week({ monday: day(['09:00', '09:00']) }),
      [{ day: 'monday', index: 0, code: 'equal' }],
    ],
    [
      'overlapping intervals of the same day: the error is on the later one',
      week({ monday: day(['09:00', '13:00'], ['12:00', '18:00']) }),
      [{ day: 'monday', index: 1, code: 'overlap' }],
    ],
    [
      'overlapping even if written in reverse order',
      week({ monday: day(['14:00', '18:00'], ['09:00', '15:00']) }),
      [{ day: 'monday', index: 1, code: 'overlap' }],
    ],
    [
      'an interval inside another',
      week({ monday: day(['09:00', '18:00'], ['10:00', '11:00']) }),
      [{ day: 'monday', index: 1, code: 'overlap' }],
    ],
    [
      'an incomplete or equal interval is not compared',
      week({ monday: day(['09:00', '18:00'], ['10:00', '10:00'], ['', '12:00']) }),
      [
        { day: 'monday', index: 1, code: 'equal' },
        { day: 'monday', index: 2, code: 'missing' },
      ],
    ],
    [
      'past midnight, the next day starts after it ends: fine',
      week({ monday: day(['22:00', '02:00']), tuesday: day(['09:00', '18:00']) }),
      [],
    ],
    [
      'past midnight, the next day starts before it ends',
      week({ monday: day(['22:00', '02:00']), tuesday: day(['01:00', '05:00']) }),
      [{ day: 'tuesday', index: 0, code: 'overlapPrevious', other: 'monday' }],
    ],
    [
      'past midnight until the very minute the next day starts: touches, fine',
      week({ monday: day(['22:00', '02:00']), tuesday: day(['02:00', '05:00']) }),
      [],
    ],
    [
      'closing at 00:00 is the end of the day: it does not spill',
      week({ monday: day(['18:00', '00:00']), tuesday: day(['00:00', '05:00']) }),
      [],
    ],
    [
      'a 24 hour day overlaps what spills from the day before',
      week({ monday: day(['22:00', '02:00']), tuesday: ALL_DAY }),
      [{ day: 'tuesday', index: null, code: 'overlapPrevious', other: 'monday' }],
    ],
    [
      'a 24 hour day after a day that does not spill is fine',
      week({ monday: day(['09:00', '00:00']), tuesday: ALL_DAY }),
      [],
    ],
    [
      'the week is circular: Sunday spills into Monday',
      week({ sunday: day(['22:00', '03:00']), monday: day(['02:00', '09:00']) }),
      [{ day: 'monday', index: 0, code: 'overlapPrevious', other: 'sunday' }],
    ],
    [
      'Sunday spilling into a 24 hour Monday',
      week({ sunday: day(['22:00', '03:00']), monday: ALL_DAY }),
      [{ day: 'monday', index: null, code: 'overlapPrevious', other: 'sunday' }],
    ],
    [
      'a 24 hour day does not spill into the next one',
      week({ monday: ALL_DAY, tuesday: day(['00:00', '09:00']) }),
      [],
    ],
    [
      'two errors on one interval: overlap with the same day and with the day before',
      week({
        monday: day(['22:00', '03:00']),
        tuesday: day(['01:00', '04:00'], ['02:00', '05:00']),
      }),
      [
        { day: 'tuesday', index: 0, code: 'overlapPrevious', other: 'monday' },
        { day: 'tuesday', index: 1, code: 'overlap' },
        { day: 'tuesday', index: 1, code: 'overlapPrevious', other: 'monday' },
      ],
    ],
  ];

  it.each(cases)('%s', (_name, input, expected) => {
    expect(validateWeek(input)).toEqual(expected);
  });
});

describe('opening hours: copy', () => {
  it('writes a copy of the day on the others, without sharing the intervals', () => {
    const source = week({ monday: day(['09:00', '13:00'], ['14:00', '18:00']) });
    const result = copyDay(source, 'monday', ['tuesday', 'friday', 'monday']);
    expect(result.tuesday).toEqual(source.monday);
    expect(result.friday).toEqual(source.monday);
    expect(result.tuesday.intervals).not.toBe(source.monday.intervals);
    expect(result.tuesday.intervals[0]).not.toBe(source.monday.intervals[0]);
    expect(result.wednesday).toEqual(source.wednesday);
    expect(source.tuesday).toEqual({ all_day: false, intervals: [] });
  });

  it('copies a closed day and a 24 hour day', () => {
    expect(copyDay(week({ monday: ALL_DAY }), 'monday', ['sunday']).sunday).toEqual(ALL_DAY);
    const open = week({ sunday: day(['09:00', '12:00']) });
    expect(copyDay(open, 'monday', ['sunday']).sunday).toEqual({ all_day: false, intervals: [] });
  });

  it('offers «all» and «Monday to Friday» without the day of origin', () => {
    expect(copyPreset('wednesday', 'all')).toEqual([
      'monday',
      'tuesday',
      'thursday',
      'friday',
      'saturday',
      'sunday',
    ]);
    expect(copyPreset('wednesday', 'weekdays')).toEqual([
      'monday',
      'tuesday',
      'thursday',
      'friday',
    ]);
    expect(copyPreset('sunday', 'weekdays')).toHaveLength(5);
  });
});

describe('opening hours: server errors', () => {
  const current = week({ tuesday: day(['09:00', '13:00'], ['14:00', '18:00']) });

  it('reads a list for the day and an index object for the intervals', () => {
    const result = normalizeServerErrors(
      { tuesday: { '1': ['second'] }, friday: ['whole day'] },
      current,
    );
    expect(result.tuesday).toEqual({ day: [], items: { 1: ['second'] } });
    expect(result.friday).toEqual({ day: ['whole day'], items: {} });
    expect(result.monday).toBeUndefined();
  });

  it('puts into the day what has no interval to go to, and ignores the empty and the odd', () => {
    const result = normalizeServerErrors(
      {
        tuesday: { '5': ['out of range'], all_day: ['odd key'] },
        monday: [],
        sunday: null,
        x: ['y'],
      },
      current,
    );
    expect(result.tuesday).toEqual({ day: ['out of range', 'odd key'], items: {} });
    expect(Object.keys(result)).toEqual(['tuesday']);
    expect(normalizeServerErrors(undefined, current)).toEqual({});
  });
});

describe('opening hours: day names', () => {
  it.each([
    ['it', ['Lunedì', 'Martedì', 'Domenica']],
    ['en', ['Monday', 'Tuesday', 'Sunday']],
  ])('in %s, with a capital', (locale, [first, second, last]) => {
    expect(weekdayName('monday', locale)).toBe(first);
    expect(weekdayName('tuesday', locale)).toBe(second);
    expect(weekdayName('sunday', locale)).toBe(last);
  });

  it('falls back to English for a locale that does not exist', () => {
    expect(weekdayName('monday', 'not a locale')).toBe('Monday');
  });
});
