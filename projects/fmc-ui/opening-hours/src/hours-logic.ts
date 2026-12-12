/*
 * Logica pura del campo orari di @fmc/ui/opening-hours: valore, controlli e copie, senza Angular
 * né DOM, così si prova con test a tabella. Il contratto è quello del backend, in lettura e in
 * scrittura: sempre sette giorni, `{ all_day, intervals: [{ opens, closes }] }`.
 *
 * - Chiuso: `all_day` falso e nessun intervallo. Aperto 24 ore: `all_day` vero e nessun intervallo.
 * - Un intervallo con `closes` prima di `opens` passa la mezzanotte (finisce il giorno dopo);
 *   `00:00` come chiusura è la fine della giornata; `opens` uguale a `closes` non è valido.
 * - La settimana è circolare: ciò che sfora la domenica entra nel lunedì.
 * - Indici degli errori del server: da 0, come gli elementi di `intervals`.
 */

export const FMC_WEEKDAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;

export type FmcWeekday = (typeof FMC_WEEKDAYS)[number];

export interface FmcHoursInterval {
  /** «HH:MM», o stringa vuota finché l'utente non l'ha scritta. */
  opens: string;
  closes: string;
}

export interface FmcDayHours {
  all_day: boolean;
  intervals: FmcHoursInterval[];
}

export type FmcWeeklyHours = Record<FmcWeekday, FmcDayHours>;

/** Intervallo proposto quando si apre un giorno che prima era chiuso. */
export const FMC_DEFAULT_INTERVAL: Readonly<FmcHoursInterval> = {
  opens: '09:00',
  closes: '18:00',
};

const DAY_END = 24 * 60;

export function emptyWeek(): FmcWeeklyHours {
  return Object.fromEntries(
    FMC_WEEKDAYS.map((day) => [day, { all_day: false, intervals: [] }]),
  ) as unknown as FmcWeeklyHours;
}

/** «HH:MM» (o «HH:MM:SS») valido, altrimenti stringa vuota. */
function normalizeTime(value: unknown): string {
  if (typeof value !== 'string') return '';
  const match = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(value.trim());
  if (!match) return '';
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours < 24 && minutes < 60 ? `${match[1]}:${match[2]}` : '';
}

/**
 * Valore in ingresso → settimana completa: `null`, un oggetto qualunque o giorni mancanti
 * diventano giorni chiusi. Un giorno 24 ore non ha intervalli. Non modifica l'ingresso.
 */
export function normalizeWeek(value: unknown): FmcWeeklyHours {
  const week = emptyWeek();
  if (!value || typeof value !== 'object') return week;
  for (const day of FMC_WEEKDAYS) {
    const raw = (value as Record<string, unknown>)[day];
    if (!raw || typeof raw !== 'object') continue;
    const { all_day, intervals } = raw as { all_day?: unknown; intervals?: unknown };
    if (all_day === true) {
      week[day] = { all_day: true, intervals: [] };
      continue;
    }
    week[day] = {
      all_day: false,
      intervals: Array.isArray(intervals)
        ? intervals
            .filter((i) => i && typeof i === 'object')
            .map((i: { opens?: unknown; closes?: unknown }) => ({
              opens: normalizeTime(i.opens),
              closes: normalizeTime(i.closes),
            }))
        : [],
    };
  }
  return week;
}

export function isDayOpen(day: FmcDayHours): boolean {
  return day.all_day || day.intervals.length > 0;
}

/** Minuti dalla mezzanotte, o null se il testo non è un'ora «HH:MM». */
export function parseTime(time: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/**
 * Inizio e fine in minuti dall'inizio del giorno di apertura. Oltre la mezzanotte la fine supera
 * 1440; la chiusura `00:00` è la fine della giornata (1440). Null se manca un'ora o se sono uguali.
 */
export function intervalSpan(interval: FmcHoursInterval): { start: number; end: number } | null {
  const start = parseTime(interval.opens);
  const end = parseTime(interval.closes);
  if (start === null || end === null || start === end) return null;
  if (end === 0) return { start, end: DAY_END };
  return { start, end: end > start ? end : end + DAY_END };
}

/** L'intervallo finisce il giorno dopo («giorno dopo» accanto all'ora di chiusura). */
export function crossesMidnight(interval: FmcHoursInterval): boolean {
  const span = intervalSpan(interval);
  return !!span && span.end > DAY_END;
}

export type FmcHoursErrorCode = 'missing' | 'equal' | 'overlap' | 'overlapPrevious';

export interface FmcHoursError {
  day: FmcWeekday;
  /** Indice dell'intervallo (da 0), o null se l'errore è del giorno (un giorno 24 ore). */
  index: number | null;
  code: FmcHoursErrorCode;
  /** Per `overlapPrevious`: il giorno da cui l'intervallo sfora. */
  other?: FmcWeekday;
}

export function previousDay(day: FmcWeekday): FmcWeekday {
  const index = FMC_WEEKDAYS.indexOf(day);
  return FMC_WEEKDAYS[(index + FMC_WEEKDAYS.length - 1) % FMC_WEEKDAYS.length];
}

/** Quanti minuti del giorno dopo occupa ciò che sfora da questo giorno (0 se niente). */
function spillOf(day: FmcDayHours): number {
  if (day.all_day) return 0;
  let spill = 0;
  for (const interval of day.intervals) {
    const span = intervalSpan(interval);
    if (span && span.end > DAY_END) spill = Math.max(spill, span.end - DAY_END);
  }
  return spill;
}

/**
 * I controlli del piano (il backend deve fare gli stessi), giorno per giorno e in settimana circolare:
 * - `missing`: manca l'apertura o la chiusura;
 * - `equal`: apertura uguale a chiusura;
 * - `overlap`: sovrapposto a un intervallo precedente dello stesso giorno (se si toccano va bene);
 * - `overlapPrevious`: sovrapposto a ciò che sfora dal giorno prima (domenica → lunedì); un giorno
 *   24 ore ha l'errore sul giorno (`index` null).
 * L'errore sta sull'intervallo che viene dopo; un intervallo incompleto o uguale non si confronta.
 */
export function validateWeek(week: FmcWeeklyHours): FmcHoursError[] {
  const errors: FmcHoursError[] = [];
  for (const day of FMC_WEEKDAYS) {
    const hours = week[day];
    const before = previousDay(day);
    const spill = spillOf(week[before]);
    if (hours.all_day) {
      if (spill > 0) errors.push({ day, index: null, code: 'overlapPrevious', other: before });
      continue;
    }
    const spans: ({ start: number; end: number } | null)[] = [];
    hours.intervals.forEach((interval, index) => {
      if (parseTime(interval.opens) === null || parseTime(interval.closes) === null) {
        spans.push(null);
        errors.push({ day, index, code: 'missing' });
        return;
      }
      const span = intervalSpan(interval);
      spans.push(span);
      if (!span) {
        errors.push({ day, index, code: 'equal' });
        return;
      }
      const clash = spans
        .slice(0, index)
        .some((other) => other && span.start < other.end && other.start < span.end);
      if (clash) errors.push({ day, index, code: 'overlap' });
      if (span.start < spill) errors.push({ day, index, code: 'overlapPrevious', other: before });
    });
  }
  return errors;
}

/** Copia del giorno, senza condividere gli intervalli con l'originale. */
export function cloneDay(day: FmcDayHours): FmcDayHours {
  return { all_day: day.all_day, intervals: day.intervals.map((i) => ({ ...i })) };
}

/** Settimana nuova con l'orario di `from` scritto sui giorni `targets`; l'originale non cambia. */
export function copyDay(
  week: FmcWeeklyHours,
  from: FmcWeekday,
  targets: Iterable<FmcWeekday>,
): FmcWeeklyHours {
  const next = { ...week };
  for (const target of targets) {
    if (target !== from) next[target] = cloneDay(week[from]);
  }
  return next;
}

/** Giorni dopo «Tutti» o «Lunedì-venerdì», senza il giorno di partenza. */
export function copyPreset(from: FmcWeekday, preset: 'all' | 'weekdays'): FmcWeekday[] {
  const pool = preset === 'all' ? FMC_WEEKDAYS : FMC_WEEKDAYS.slice(0, 5);
  return pool.filter((day) => day !== from);
}

/** Errori del server di un giorno: testi del giorno e testi per indice di intervallo. */
export interface FmcDayServerErrors {
  day: string[];
  items: Record<number, string[]>;
}

/** Forma accettata: per giorno una lista di testi, oppure un oggetto indice → lista di testi. */
export type FmcHoursServerErrors = Partial<Record<FmcWeekday, string[] | Record<string, string[]>>>;

function toTexts(value: unknown): string[] {
  if (typeof value === 'string') return value ? [value] : [];
  return Array.isArray(value) ? value.filter((t): t is string => typeof t === 'string' && !!t) : [];
}

/**
 * Errori del server → per giorno. Una chiave che non è un indice di intervallo valido (o fuori
 * dall'elenco) vale per il giorno intero: un errore non si perde mai.
 */
export function normalizeServerErrors(
  raw: unknown,
  week: FmcWeeklyHours,
): Partial<Record<FmcWeekday, FmcDayServerErrors>> {
  const result: Partial<Record<FmcWeekday, FmcDayServerErrors>> = {};
  if (!raw || typeof raw !== 'object') return result;
  for (const day of FMC_WEEKDAYS) {
    const value = (raw as Record<string, unknown>)[day];
    if (value === undefined || value === null) continue;
    const entry: FmcDayServerErrors = { day: [], items: {} };
    if (Array.isArray(value) || typeof value === 'string') {
      entry.day.push(...toTexts(value));
    } else if (typeof value === 'object') {
      for (const [key, texts] of Object.entries(value)) {
        const index = /^\d+$/.test(key) ? Number(key) : -1;
        if (index >= 0 && index < week[day].intervals.length) {
          (entry.items[index] ??= []).push(...toTexts(texts));
        } else {
          entry.day.push(...toTexts(texts));
        }
      }
    }
    if (entry.day.length || Object.values(entry.items).some((l) => l.length)) result[day] = entry;
  }
  return result;
}

/** Nome del giorno nella lingua data, con l'iniziale maiuscola («Lunedì», «Monday»). */
export function weekdayName(day: FmcWeekday, locale: string): string {
  // 1 gennaio 2024 era un lunedì: stessa data di riferimento per ogni lingua, fuso UTC
  const date = new Date(Date.UTC(2024, 0, 1 + FMC_WEEKDAYS.indexOf(day)));
  let name: string;
  try {
    name = new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(date);
  } catch {
    name = new Intl.DateTimeFormat('en', { weekday: 'long', timeZone: 'UTC' }).format(date);
  }
  return name.charAt(0).toUpperCase() + name.slice(1);
}
