const TZ = 'Europe/Amsterdam';

/** "za 6 dec 14:30" in Nederlandse tijd. */
export function nlDateTime(iso: string): string {
  return new Intl.DateTimeFormat('nl-NL', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

/** "14:30" in Nederlandse tijd. */
export function nlTime(iso: string): string {
  return new Intl.DateTimeFormat('nl-NL', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;
