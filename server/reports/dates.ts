/** Calendar date (YYYY-MM-DD) of an instant in a time zone. */
export function localDate(instant: Date | number, timezone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant);
}

/** Offset of a time zone from UTC at an instant, in minutes (Asia/Phnom_Penh: +420). */
function offsetMinutes(instant: Date, timezone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(instant);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((asUtc - instant.getTime()) / 60_000);
}

/** The UTC instant at which a local calendar day starts in a time zone. */
export function startOfLocalDay(date: string, timezone: string): Date {
  const guess = new Date(`${date}T00:00:00Z`);
  // Two passes handle a day on which the offset changes (daylight saving time).
  let t = new Date(guess.getTime() - offsetMinutes(guess, timezone) * 60_000);
  t = new Date(guess.getTime() - offsetMinutes(t, timezone) * 60_000);
  return t;
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
