// Nome di un file scaricato dall'API: lo dà il backend nell'intestazione Content-Disposition (D50),
// il frontend non lo compone. `filename*` (RFC 5987/6266) porta i caratteri non ASCII e, quando c'è,
// vince su `filename`. Del nome si tiene solo l'ultimo tratto: un `../` del server non deve
// diventare un percorso nel nome del file scaricato.

/** Parametri dell'intestazione: `; nome=valore`, con il valore tra virgolette o senza. */
const PARAMETER = /;\s*([^=;\s]+)\s*=\s*("(?:[^"\\]|\\.)*"|[^";\s][^;]*)/g;
/** Valore esteso: `charset'lingua'testo-con-percentuali`. */
const EXTENDED = /^([^']*)'[^']*'(.*)$/;

function unquote(value: string): string {
  const text = value.trim();
  return text.startsWith('"') ? text.slice(1, -1).replace(/\\(.)/g, '$1') : text;
}

/** Decodifica il valore di `filename*`; `null` se il charset non è noto o il testo è guasto. */
function decodeExtended(value: string): string | null {
  const match = EXTENDED.exec(value.trim());
  if (!match) return null;
  const charset = match[1].toLowerCase();
  try {
    if (charset === 'utf-8') return decodeURIComponent(match[2]);
    if (charset === 'iso-8859-1') {
      return match[2].replace(/%([0-9a-f]{2})/gi, (_, hex: string) =>
        String.fromCharCode(parseInt(hex, 16)),
      );
    }
  } catch {
    // Percentuali malformate (`%E0%A4%A`): il nome esteso non si può usare, resta `filename`.
  }
  return null;
}

// Senza i caratteri di controllo (C0, DEL, C1): un `\n` o un NUL nel nome non devono arrivare al
// file system né a un'intestazione. `.` e `..` non sono nomi di file: sono voci di cartella.
function baseName(name: string | null): string | null {
  const clean = name?.replace(/\p{Cc}/gu, '');
  const last = clean?.split(/[\\/]/).pop()?.trim();
  return last && last !== '.' && last !== '..' ? last : null;
}

/**
 * Nome del file dall'intestazione `Content-Disposition`, o `null` se manca, è malformata o non ha
 * un nome. `filename*=UTF-8''…` vince su `filename="…"`.
 */
export function fileNameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  let plain: string | null = null;
  let extended: string | null = null;
  for (const [, name, value] of header.matchAll(PARAMETER)) {
    const key = name.toLowerCase();
    if (key === 'filename*' && extended === null) extended = decodeExtended(value);
    else if (key === 'filename' && plain === null) plain = unquote(value);
  }
  return baseName(extended) ?? baseName(plain);
}
