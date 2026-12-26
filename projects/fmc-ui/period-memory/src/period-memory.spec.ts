import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FMC_TODAY } from '@fmc/ui/texts';
import { fmcNearestPeriod, fmcPeriodFromParams, fmcPeriodParams, type FmcPeriod } from './period';
import { FMC_PERIOD_KEY, FmcPeriodMemory } from './period-memory';

const CURRENT: FmcPeriod = { mode: 'month', year: 2026, month: 12 };
const stored = () => sessionStorage.getItem('fmc-period');

describe('FmcPeriodMemory', () => {
  function memory(providers: unknown[] = []): FmcPeriodMemory {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [{ provide: FMC_TODAY, useValue: () => '2026-12-26' }, ...(providers as [])],
    });
    return TestBed.inject(FmcPeriodMemory);
  }

  beforeEach(() => sessionStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('starts from the current month, and writes nothing until someone chooses', () => {
    const service = memory();
    expect(service.remembered()).toBeNull();
    expect(service.period()).toEqual(CURRENT);
    expect(service.use()).toEqual(CURRENT);
    expect(service.use(null)).toEqual(CURRENT);
    expect(service.month()).toEqual(CURRENT);
    expect(stored()).toBeNull();
  });

  it('remembers a choice from a page to the other', () => {
    memory().set({ mode: 'year', year: 2025, month: 3 });
    expect(JSON.parse(stored()!)).toEqual({ mode: 'year', year: 2025, month: 3 });
    expect(memory().use()).toEqual({ mode: 'year', year: 2025, month: 3 });
  });

  it('puts the address before the storage, and remembers it', () => {
    const first = memory();
    first.set({ mode: 'month', year: 2025, month: 3 });
    expect(first.use({ mode: 'month', year: 2024, month: 7 })).toEqual({
      mode: 'month',
      year: 2024,
      month: 7,
    });
    expect(memory().period()).toEqual({ mode: 'month', year: 2024, month: 7 });
  });

  it('keeps the month with a year of an address', () => {
    const service = memory();
    service.set({ mode: 'month', year: 2025, month: 3 });
    expect(service.use({ mode: 'year', year: 2023 })).toEqual({
      mode: 'year',
      year: 2023,
      month: 3,
    });
  });

  it('gives a page of months the month of a remembered year, without changing the mode', () => {
    const service = memory();
    service.set({ mode: 'year', year: 2025, month: 3 });
    expect(service.month()).toEqual({ mode: 'month', year: 2025, month: 3 });
    expect(service.remembered()?.mode).toBe('year');
    service.set({ mode: 'month', year: 2024, month: 5 }, { keepMode: true });
    expect(service.remembered()).toEqual({ mode: 'year', year: 2024, month: 5 });
  });

  it('takes the year and month of a «Reset», never its mode, and only over a choice', () => {
    const service = memory();
    service.resetTo({ mode: 'year', year: 2026, month: 12 });
    expect(service.remembered()).toBeNull();
    expect(stored()).toBeNull();
    service.set({ mode: 'month', year: 2025, month: 3 });
    service.resetTo({ mode: 'year', year: 2026, month: 12 });
    expect(service.remembered()).toEqual({ mode: 'month', year: 2026, month: 12 });
    service.resetTo({ mode: 'all', year: 2020, month: 1 });
    expect(service.remembered()).toEqual({ mode: 'month', year: 2026, month: 12 });
  });

  it('keeps the remembered year when a page of months takes a month from its address', () => {
    const service = memory();
    service.set({ mode: 'year', year: 2025, month: 3 });
    expect(service.month({ mode: 'month', year: 2024, month: 7 })).toEqual({
      mode: 'month',
      year: 2024,
      month: 7,
    });
    expect(service.remembered()).toEqual({ mode: 'year', year: 2024, month: 7 });
    expect(service.month({ mode: 'year', year: 2023 })).toEqual({
      mode: 'month',
      year: 2023,
      month: 7,
    });
    expect(service.remembered()).toEqual({ mode: 'year', year: 2023, month: 7 });
  });

  it('keeps the remembered month with a year in the address of a page of months', () => {
    const service = memory();
    service.set({ mode: 'month', year: 2025, month: 3 });
    expect(service.month({ mode: 'year', year: 2024 })).toEqual({
      mode: 'month',
      year: 2024,
      month: 3,
    });
    expect(service.remembered()).toEqual({ mode: 'month', year: 2024, month: 3 });
  });

  it('remembers a month for a page of months while nothing is remembered', () => {
    const service = memory();
    service.month({ mode: 'year', year: 2024 });
    expect(service.remembered()).toEqual({ mode: 'month', year: 2024, month: 12 });
  });

  it('gives the nearest allowed period for a remembered one outside `years`, kept as it is', () => {
    const service = memory();
    service.set({ mode: 'month', year: 2027, month: 4 });
    expect(service.use(null, { years: { max: 2026 } })).toEqual(CURRENT);
    expect(service.month(null, { years: { min: 2020, max: 2026 } })).toEqual(CURRENT);
    expect(service.use(null, { years: { max: 2030 } })).toEqual({
      mode: 'month',
      year: 2027,
      month: 4,
    });
    expect(service.remembered()).toEqual({ mode: 'month', year: 2027, month: 4 });
  });

  it('leaves a period of the address outside `years` as it is', () => {
    const service = memory();
    const address = { mode: 'month', year: 2031, month: 2 } as const;
    expect(service.use(address, { years: { max: 2026 } })).toEqual(address);
    expect(service.remembered()).toEqual(address);
  });

  it('takes the mode of the choice with `keepMode` while nothing is remembered', () => {
    const service = memory();
    service.set({ mode: 'month', year: 2024, month: 5 }, { keepMode: true });
    expect(service.remembered()).toEqual({ mode: 'month', year: 2024, month: 5 });
  });

  it('never remembers «all», nor what is not a period', () => {
    const service = memory();
    service.set({ mode: 'all', year: 2025, month: 3 });
    service.set({ mode: 'month', year: 2025, month: 13 });
    service.set({ mode: 'month', year: 25, month: 1 });
    expect(service.remembered()).toBeNull();
    expect(stored()).toBeNull();
  });

  it('ignores a value broken or not valid in the storage', () => {
    for (const value of [
      '{broken',
      '"text"',
      'null',
      '{"mode":"all","year":2025,"month":1}',
      '{"mode":"month","year":"2025","month":1}',
      '{"mode":"month","year":2025}',
      '{"mode":"month","year":2025,"month":0}',
    ]) {
      sessionStorage.setItem('fmc-period', value);
      expect(memory().period(), value).toEqual(CURRENT);
    }
  });

  it('works in memory when the storage throws on read and on write', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    const service = memory();
    expect(service.period()).toEqual(CURRENT);
    service.set({ mode: 'year', year: 2025, month: 3 });
    expect(service.period()).toEqual({ mode: 'year', year: 2025, month: 3 });
    service.clear();
    expect(service.period()).toEqual(CURRENT);
  });

  it('forgets everything at logout', () => {
    const service = memory();
    service.set({ mode: 'year', year: 2025, month: 3 });
    service.clear();
    expect(service.remembered()).toBeNull();
    expect(stored()).toBeNull();
    expect(memory().period()).toEqual(CURRENT);
  });

  it('uses the key the site gives', () => {
    const service = memory([{ provide: FMC_PERIOD_KEY, useValue: 'site-period' }]);
    service.set({ mode: 'year', year: 2025, month: 3 });
    expect(sessionStorage.getItem('site-period')).not.toBeNull();
    expect(stored()).toBeNull();
  });

  it('does not touch the storage outside the browser', () => {
    const read = vi.spyOn(Storage.prototype, 'getItem');
    const write = vi.spyOn(Storage.prototype, 'setItem');
    const service = memory([{ provide: PLATFORM_ID, useValue: 'server' }]);
    service.set({ mode: 'year', year: 2025, month: 3 });
    expect(service.period().year).toBe(2025);
    expect(read).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });
});

describe('fmcNearestPeriod', () => {
  const near = (year: number, month: number, years: Parameters<typeof fmcNearestPeriod>[1]) => {
    const found = fmcNearestPeriod({ mode: 'month', year, month }, years, '2026-03-18');
    return `${found.year}-${found.month}`;
  };

  it('is the current month for a year too far ahead of what is allowed', () => {
    expect(near(2027, 8, { max: 2026 })).toBe('2026-3');
    expect(near(2029, 8, [2024, 2026])).toBe('2026-3');
  });

  it('is the last or the first month of the nearest year otherwise', () => {
    expect(near(2031, 4, { min: 2024, max: 2028 })).toBe('2028-12');
    expect(near(2019, 4, { min: 2024, max: 2028 })).toBe('2024-1');
    expect(near(2023, 4, [2021, 2026])).toBe('2021-12');
    expect(near(2026, 4, { min: 2020, max: 2023 })).toBe('2023-12');
  });

  it('leaves a period inside the limits, or with no limits, as it is', () => {
    expect(near(2025, 4, { max: 2026 })).toBe('2025-4');
    expect(near(2099, 4, null)).toBe('2099-4');
    expect(near(2099, 4, [])).toBe('2099-4');
  });
});

describe('fmcPeriodFromParams and fmcPeriodParams', () => {
  it('reads a month and a whole year', () => {
    expect(fmcPeriodFromParams({ year: '2026', month: '3' })).toEqual({
      mode: 'month',
      year: 2026,
      month: 3,
    });
    expect(fmcPeriodFromParams({ year: 2026, month: '03' })).toEqual({
      mode: 'month',
      year: 2026,
      month: 3,
    });
    expect(fmcPeriodFromParams({ year: '2026', month: '0' })).toEqual({ mode: 'year', year: 2026 });
    expect(fmcPeriodFromParams({ year: '2026' })).toEqual({ mode: 'year', year: 2026 });
    expect(fmcPeriodFromParams({ year: ['2020', '2026'] })).toEqual({ mode: 'year', year: 2026 });
  });

  it('gives null for what is not a period', () => {
    for (const params of [
      null,
      undefined,
      {},
      { month: '3' },
      { year: '26' },
      { year: '0999' },
      { year: '2026', month: '13' },
      { year: '2026', month: 'x' },
      { year: {} },
    ]) {
      expect(fmcPeriodFromParams(params), JSON.stringify(params)).toBeNull();
    }
  });

  it('takes the last value given of a repeated parameter', () => {
    expect(fmcPeriodFromParams({ year: ['2026', ''], month: ['3', ''] })).toEqual({
      mode: 'month',
      year: 2026,
      month: 3,
    });
  });

  it('writes the parameters of a period', () => {
    expect(fmcPeriodParams({ mode: 'month', year: 2026, month: 3 })).toEqual({
      year: 2026,
      month: 3,
    });
    expect(fmcPeriodParams({ mode: 'year', year: 2026, month: 3 })).toEqual({ year: 2026 });
    expect(fmcPeriodParams({ mode: 'all', year: 2026, month: 3 })).toEqual({});
  });
});
