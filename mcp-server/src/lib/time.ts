import { ToolError } from './errors.js';

/** ISO 8601 con fuso esplicito: "Z" oppure "+hh:mm"/"-hh:mm". */
export const ISO_DATETIME_WITH_OFFSET =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|([+-])(\d{2}):(\d{2}))$/;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export interface ParsedIso {
  epochMs: number;
  offsetMinutes: number;
  /** Ora locale scritta nella stringa (0-23), cioè l'ora nel fuso del luogo. */
  localHour: number;
}

/** Legge una data ISO 8601 con fuso esplicito; lancia INVALID_INPUT se il formato non è valido. */
export function parseIso(iso: string): ParsedIso {
  const match = ISO_DATETIME_WITH_OFFSET.exec(iso);
  const epochMs = Date.parse(iso);
  if (!match || Number.isNaN(epochMs)) {
    throw new ToolError(
      'INVALID_INPUT',
      `Data non valida: "${iso}". Usa ISO 8601 con fuso esplicito, es. 2027-03-01T08:30:00+01:00.`,
    );
  }
  const offsetMinutes =
    match[7] === 'Z' ? 0 : (match[8] === '-' ? -1 : 1) * (Number(match[9]) * 60 + Number(match[10]));
  return { epochMs, offsetMinutes, localHour: Number(match[4]) };
}

/** Minuti tra due istanti ISO, anche con fusi diversi (negativo se `toIso` precede `fromIso`). */
export function minutesBetween(fromIso: string, toIso: string): number {
  return Math.round((parseIso(toIso).epochMs - parseIso(fromIso).epochMs) / MINUTE);
}

/**
 * true se l'intervallo [start, end], letto nel fuso di `start`, copre almeno
 * `minOverlapMinutes` della fascia notturna 01:00–05:00.
 */
export function overlapsNight(startIso: string, endIso: string, minOverlapMinutes = 60): boolean {
  const start = parseIso(startIso);
  const end = parseIso(endIso);
  const shift = start.offsetMinutes * MINUTE;
  const s = start.epochMs + shift;
  const e = end.epochMs + shift;
  if (e <= s) return false;
  for (let day = Math.floor(s / DAY) - 1; day <= Math.floor(e / DAY); day++) {
    const windowStart = day * DAY + 1 * HOUR;
    const windowEnd = day * DAY + 5 * HOUR;
    const overlap = Math.min(e, windowEnd) - Math.max(s, windowStart);
    if (overlap >= minOverlapMinutes * MINUTE) return true;
  }
  return false;
}

const pad = (n: number): string => String(n).padStart(2, '0');

/** Ora locale senza fuso, come la restituiscono alcuni fornitori (es. Kiwi: "2027-02-12T13:00:00"). */
export const LOCAL_DATETIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?$/;

/** true se il nome è un fuso IANA riconosciuto, es. "Europe/Rome". */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** Parti dell'ora locale di un istante in un fuso, con l'offset in minuti. */
function zonedParts(epochMs: number, timeZone: string): { parts: Record<string, string>; offsetMinutes: number } {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = Object.fromEntries(formatter.formatToParts(new Date(epochMs)).map((p) => [p.type, p.value]));
  const localAsUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  return { parts, offsetMinutes: Math.round((localAsUtc - epochMs) / MINUTE) };
}

/**
 * Converte un istante (es. "2027-03-01T07:30:00Z") nell'ora locale del fuso IANA
 * indicato, con offset esplicito. Se il fuso non è valido restituisce l'istante in UTC.
 */
export function toZonedIso(instantIso: string, timeZone: string | undefined): string {
  const date = new Date(instantIso);
  if (Number.isNaN(date.getTime())) {
    throw new ToolError('UPSTREAM_BAD_RESPONSE', `Orario non valido nella risposta del fornitore: "${instantIso}".`);
  }
  const wholeSeconds = Math.floor(date.getTime() / 1000) * 1000;
  const utcIso = new Date(wholeSeconds).toISOString().replace('.000Z', 'Z');
  if (!timeZone || !isValidTimeZone(timeZone)) return utcIso;

  const { parts, offsetMinutes } = zonedParts(wholeSeconds, timeZone);
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${sign}${pad(
    Math.floor(abs / 60),
  )}:${pad(abs % 60)}`;
}

/**
 * Aggiunge l'offset corretto (ora legale compresa) a un'ora locale senza fuso,
 * es. ("2027-07-12T13:00:00", "Europe/Rome") → "2027-07-12T13:00:00+02:00".
 */
export function localToZonedIso(local: string, timeZone: string): string {
  const match = LOCAL_DATETIME.exec(local);
  if (!match || !isValidTimeZone(timeZone)) {
    throw new ToolError('INVALID_INPUT', `Impossibile collocare "${local}" nel fuso "${timeZone}".`);
  }
  const wall = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6] ?? 0),
  );
  const firstGuess = wall - zonedParts(wall, timeZone).offsetMinutes * MINUTE;
  const instant = wall - zonedParts(firstGuess, timeZone).offsetMinutes * MINUTE;
  return toZonedIso(new Date(instant).toISOString(), timeZone);
}

/** Durata leggibile in italiano, es. "2 h 15 min". */
export function formatDuration(minutes: number): string {
  const sign = minutes < 0 ? '-' : '';
  const abs = Math.abs(Math.round(minutes));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h === 0) return `${sign}${m} min`;
  return m === 0 ? `${sign}${h} h` : `${sign}${h} h ${m} min`;
}
