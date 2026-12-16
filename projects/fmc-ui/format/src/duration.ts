// Durate mostrate all'utente: un solo formato, «HH:MM» a due cifre (04:00, 120:30, -03:00), lo
// stesso del server (D48). Il segno sta davanti e le ore possono superare 99.

/**
 * Minuti in "HH:MM" con le ore a due cifre (es. 90 -> "01:30", 240 -> "04:00").
 * Le ore possono superare 99 ("120:30"); i valori negativi tengono il segno davanti ("-03:00");
 * i decimali si arrotondano al minuto sul valore assoluto. Un valore non numerico (NaN, null,
 * undefined) dà un testo vuoto: meglio una cella vuota di un «00:00» che sembra un dato vero.
 */
export function formatDuration(minutes: number | null | undefined): string {
  if (minutes == null || !Number.isFinite(minutes)) return '';
  const total = Math.round(Math.abs(minutes));
  // Un valore che si arrotonda a zero resta «00:00», senza segno
  const sign = minutes < 0 && total > 0 ? '-' : '';
  const hours = String(Math.floor(total / 60)).padStart(2, '0');
  const rest = String(total % 60).padStart(2, '0');
  return `${sign}${hours}:${rest}`;
}

/** Ore decimali in "HH:MM" (1.75 -> "01:45"), arrotondate al minuto; per grafici e riepiloghi. */
export function formatHours(hours: number | null | undefined): string {
  return hours == null ? '' : formatDuration(hours * 60);
}

// "HH:MM", "HH:MM:SS" o "D HH:MM:SS" (con frazione di secondo), con il segno davanti. I minuti e i
// secondi vanno da 00 a 59; le ore e i giorni possono avere quante cifre servono.
const DURATION_PATTERN = /^(-)?(?:(\d+)\s+)?(\d+):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?$/;

/**
 * Legge una durata come la scrive il server (`DurationField` di Django in JSON): "HH:MM",
 * "HH:MM:SS" o "D HH:MM:SS", anche negativa ("-03:00"). Restituisce i minuti; i secondi si
 * scartano. Un testo vuoto o non valido dà `null`, mai 0: uno zero finto sembrerebbe un dato.
 */
export function parseDuration(text: string | null | undefined): number | null {
  const match = DURATION_PATTERN.exec((text ?? '').trim());
  if (!match) return null;
  const [, sign, days, hours, minutes] = match;
  const total = (Number(days ?? 0) * 24 + Number(hours)) * 60 + Number(minutes);
  // «-00:00» vale 0, non -0
  return sign && total > 0 ? -total : total;
}
