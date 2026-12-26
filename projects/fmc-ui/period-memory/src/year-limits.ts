/** The years that can be chosen: two ends, both optional, or a list (empty = no limit). */
export type FmcYearLimits = { min?: number | null; max?: number | null } | readonly number[];

// Years of four digits, as the values are written
const FIRST_YEAR = 1000;
const LAST_YEAR = 9999;

const isList = (years: FmcYearLimits): years is readonly number[] => Array.isArray(years);

/** The first and the last year of the limits. */
export function fmcYearBounds(years: FmcYearLimits | null | undefined): {
  min: number;
  max: number;
} {
  if (years && isList(years) && years.length) {
    return { min: Math.min(...years), max: Math.max(...years) };
  }
  const ends = years && !isList(years) ? years : {};
  return { min: ends.min ?? FIRST_YEAR, max: ends.max ?? LAST_YEAR };
}

export function fmcYearAllowed(years: FmcYearLimits | null | undefined, year: number): boolean {
  if (years && isList(years) && years.length) return years.includes(year);
  const { min, max } = fmcYearBounds(years);
  return year >= min && year <= max;
}

/** The nearest allowed year before (`-1`) or after (`1`) `year`, or null. */
export function fmcNextYear(
  years: FmcYearLimits | null | undefined,
  year: number,
  step: -1 | 1,
): number | null {
  if (years && isList(years) && years.length) {
    const beyond = years.filter((other) => (step < 0 ? other < year : other > year));
    if (!beyond.length) return null;
    return step < 0 ? Math.max(...beyond) : Math.min(...beyond);
  }
  const { min, max } = fmcYearBounds(years);
  if (step < 0) return year > min ? Math.min(year - 1, max) : null;
  return year < max ? Math.max(year + 1, min) : null;
}
