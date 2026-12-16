import { formatDuration, formatHours, parseDuration } from './duration';

describe('formatDuration', () => {
  it('writes the hours with two digits', () => {
    expect(formatDuration(90)).toBe('01:30');
    expect(formatDuration(5)).toBe('00:05');
    expect(formatDuration(240)).toBe('04:00');
    expect(formatDuration(600)).toBe('10:00');
    expect(formatDuration(0)).toBe('00:00');
  });

  it('lets the hours go past 99', () => {
    expect(formatDuration(7230)).toBe('120:30');
  });

  it('keeps the sign in front', () => {
    expect(formatDuration(-180)).toBe('-03:00');
    expect(formatDuration(-75)).toBe('-01:15');
  });

  it('rounds to the minute on the absolute value, with no sign on zero', () => {
    expect(formatDuration(59.6)).toBe('01:00');
    expect(formatDuration(-1.5)).toBe('-00:02');
    expect(formatDuration(1.5)).toBe('00:02');
    expect(formatDuration(-0.2)).toBe('00:00');
  });

  it('gives an empty text for a value that is not a number', () => {
    expect(formatDuration(NaN)).toBe('');
    expect(formatDuration(null)).toBe('');
    expect(formatDuration(undefined)).toBe('');
    expect(formatDuration(Infinity)).toBe('');
  });
});

describe('formatHours', () => {
  it('writes decimal hours as HH:MM', () => {
    expect(formatHours(1.75)).toBe('01:45');
    expect(formatHours(0.5)).toBe('00:30');
    expect(formatHours(8)).toBe('08:00');
    expect(formatHours(125.5)).toBe('125:30');
  });

  it('rounds to the minute and keeps the sign', () => {
    expect(formatHours(0.1)).toBe('00:06');
    expect(formatHours(1 / 3)).toBe('00:20');
    expect(formatHours(-1.75)).toBe('-01:45');
  });

  it('gives an empty text for a value that is not a number', () => {
    expect(formatHours(NaN)).toBe('');
    expect(formatHours(null)).toBe('');
    expect(formatHours(undefined)).toBe('');
  });
});

describe('parseDuration', () => {
  it('reads HH:MM', () => {
    expect(parseDuration('01:30')).toBe(90);
    expect(parseDuration('4:00')).toBe(240);
    expect(parseDuration('00:00')).toBe(0);
    expect(parseDuration('120:30')).toBe(7230);
  });

  it('reads HH:MM:SS and drops the seconds', () => {
    expect(parseDuration('01:30:00')).toBe(90);
    expect(parseDuration('01:30:59')).toBe(90);
    expect(parseDuration('01:30:10.250000')).toBe(90);
  });

  it('reads D HH:MM:SS, the Django DurationField format', () => {
    expect(parseDuration('1 02:30:00')).toBe(1590);
    expect(parseDuration('2 00:00:00')).toBe(2880);
  });

  it('keeps the sign and ignores the spaces around', () => {
    expect(parseDuration('-03:00')).toBe(-180);
    expect(parseDuration('-03:00:00')).toBe(-180);
    expect(parseDuration('  01:15  ')).toBe(75);
    expect(parseDuration('-00:00')).toBe(0);
  });

  it('reads a negative Django duration: negative days, positive rest of the day', () => {
    // timedelta(hours=-3) in Django è "-1 21:00:00": -24 h + 21 h
    expect(parseDuration('-1 21:00:00')).toBe(-180);
    // -1 giorno e 2 h 30 min in meno → -24 h + 2 h 30 min = -21 h 30 min
    expect(parseDuration('-1 02:30:00')).toBe(-1290);
    expect(parseDuration('-2 00:00:00')).toBe(-2880);
    expect(parseDuration('-1 23:59:59.500000')).toBe(-1);
  });

  it('gives null when the text is not a valid duration', () => {
    const invalid = ['', '  ', 'abc', '1:2', '01:60', '01:30:60', '1.5', '01:30:', '01', '1 2'];
    for (const text of invalid) {
      expect(parseDuration(text)).toBeNull();
    }
    expect(parseDuration(null)).toBeNull();
    expect(parseDuration(undefined)).toBeNull();
  });

  it('reads back what formatDuration writes', () => {
    for (const minutes of [0, 5, 90, 240, 7230, -180]) {
      expect(parseDuration(formatDuration(minutes))).toBe(minutes);
    }
  });
});
