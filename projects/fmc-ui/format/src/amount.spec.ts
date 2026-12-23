import { fmcFormatAmount, fmcParseAmount } from './amount';

const it2 = { locale: 'it' };
const en = { locale: 'en' };

const valid = (value: number) => ({ kind: 'valid', value });
const of = (kind: string) => ({ kind });

describe('amounts: reading what a person writes', () => {
  // The same table is in the README
  it.each([
    ['1234,5', 1234.5],
    ['1234', 1234],
    ['1.234', 1234],
    ['1.234,5', 1234.5],
    ['1.234,50', 1234.5],
    ['1234.5', 1234.5],
    ['1234.50', 1234.5],
    ['1.234.567', 1234567],
    ['1.234.567,89', 1234567.89],
    [',5', 0.5],
    ['12,', 12],
    ['007', 7],
    ['0', 0],
    ['0,00', 0],
    ['-0', 0],
    [' 1 234,5 ', 1234.5],
    ['1 234,5 €', 1234.5],
    ['€1.234,50', 1234.5],
    ['€ -5', -5],
    ['-€ 5', -5],
    ['5€', 5],
    ['-1.234,5', -1234.5],
    ['−1.234,5', -1234.5],
  ])('it: «%s» is %s', (text, value) => {
    expect(fmcParseAmount(text, it2)).toEqual(valid(value));
  });

  it.each([
    '1.23.4',
    '12,34,5',
    '1.234.5',
    '1.2345,6',
    '12.34,5',
    '1234.567',
    '0.500',
    '1,234.5',
    'abc',
    '12a',
    '1e5',
    '-',
    '€',
    ',',
    '.',
    '--5',
    '5-',
    '€5€',
    '+5',
  ])('it: «%s» is not a number', (text) => {
    expect(fmcParseAmount(text, it2)).toEqual(of('invalid'));
  });

  it('has nothing to read in an empty text', () => {
    for (const text of ['', '   ', '  ', null, undefined]) {
      expect(fmcParseAmount(text, it2)).toEqual(of('empty'));
    }
  });

  it('refuses more decimals than allowed, never rounding them', () => {
    expect(fmcParseAmount('1,000', it2)).toEqual(of('too-many-decimals'));
    expect(fmcParseAmount('1,234', it2)).toEqual(of('too-many-decimals'));
    expect(fmcParseAmount('1234.5678', it2)).toEqual(of('too-many-decimals'));
    expect(fmcParseAmount('1,5', { locale: 'it', decimals: 0 })).toEqual(of('too-many-decimals'));
    expect(fmcParseAmount('1,234', { locale: 'it', decimals: 3 })).toEqual(valid(1.234));
    // With three decimals too, a dot with three digits after it is a thousands separator
    expect(fmcParseAmount('1.234', { locale: 'it', decimals: 3 })).toEqual(valid(1234));
  });

  it('reads the languages with the decimal point the other way round', () => {
    expect(fmcParseAmount('1,234', en)).toEqual(valid(1234));
    expect(fmcParseAmount('1,234.5', en)).toEqual(valid(1234.5));
    expect(fmcParseAmount('1234,5', en)).toEqual(valid(1234.5));
    expect(fmcParseAmount('1.5', en)).toEqual(valid(1.5));
    expect(fmcParseAmount('1.234', en)).toEqual(of('too-many-decimals'));
    expect(fmcParseAmount('1,23,4', en)).toEqual(of('invalid'));
  });

  it('takes the separators of other languages from Intl', () => {
    // Groups of spaces: a dot with three digits after it is neither a group nor a decimal
    expect(fmcParseAmount('1 234,5', { locale: 'fr' })).toEqual(valid(1234.5));
    expect(fmcParseAmount('1.234', { locale: 'fr' })).toEqual(of('invalid'));
    expect(fmcParseAmount('1.234,5', { locale: 'de' })).toEqual(valid(1234.5));
    expect(fmcParseAmount('1’234.5', { locale: 'de-CH' })).toEqual(valid(1234.5));
    expect(fmcParseAmount("1'234.5", { locale: 'de-CH' })).toEqual(valid(1234.5));
    // Indian groups: two digits, then three
    expect(fmcParseAmount('12,34,567.5', { locale: 'en-IN' })).toEqual(valid(1234567.5));
  });

  it('does not take more digits than a number holds', () => {
    expect(fmcParseAmount('9.999.999.999.999,99', it2)).toEqual(valid(9999999999999.99));
    expect(fmcParseAmount('99.999.999.999.999,99', it2)).toEqual(of('too-large'));
    expect(fmcParseAmount('1234567890123456', it2)).toEqual(of('too-large'));
    expect(fmcParseAmount('100000000000000000000000', it2)).toEqual(of('too-large'));
    // Zeros that say nothing do not count
    expect(fmcParseAmount('0000000000000000005,50', it2)).toEqual(valid(5.5));
  });
});

describe('amounts: writing a value', () => {
  it('writes the decimals asked and groups from four digits', () => {
    expect(fmcFormatAmount(1234.5, it2)).toBe('1.234,50');
    expect(fmcFormatAmount(1234.5, { locale: 'es' })).toBe('1.234,50');
    expect(fmcFormatAmount(1234.5, en)).toBe('1,234.50');
    expect(fmcFormatAmount(1234567.89, it2)).toBe('1.234.567,89');
    expect(fmcFormatAmount(0, it2)).toBe('0,00');
    expect(fmcFormatAmount(-1234.5, it2)).toBe('-1.234,50');
    expect(fmcFormatAmount(-0, it2)).toBe('0,00');
    expect(fmcFormatAmount(1234.5, { locale: 'it', decimals: 0 })).toBe('1.235');
    expect(fmcFormatAmount(1.5, { locale: 'it', decimals: 3 })).toBe('1,500');
  });

  it('takes the decimal string of the API', () => {
    expect(fmcFormatAmount('1234.50', it2)).toBe('1.234,50');
    expect(fmcFormatAmount('-5', it2)).toBe('-5,00');
  });

  it('writes nothing for what is not a number', () => {
    for (const value of [null, undefined, '', 'abc', '1,5', NaN, Infinity]) {
      expect(fmcFormatAmount(value, it2)).toBe('');
    }
  });

  it('keeps as it is what it could only write with digits made up', () => {
    expect(fmcFormatAmount('12345678901234567.89', it2)).toBe('12345678901234567.89');
    expect(fmcFormatAmount(12345678901234568, it2)).toBe('12345678901234568');
    expect(fmcFormatAmount(1e21, it2)).toBe('1e+21');
  });

  it('writes a text that reads back as the same number', () => {
    for (const locale of ['it', 'en', 'es', 'fr', 'de', 'de-CH', 'en-IN', 'pl', 'sv', 'ru']) {
      for (const value of [0, 0.05, 5, 1234.5, -1234567.89]) {
        const text = fmcFormatAmount(value, { locale });
        expect(fmcParseAmount(text, { locale }), `${locale} ${text}`).toEqual(valid(value));
      }
    }
  });
});
