import { DateTime } from 'luxon';
import { toInstant } from './dates';

/** A closing date worth a second look before saving. It is only a question: the date can still be saved. */
export function closingDoubt(closes: string, starts: string, tz: string, now: Date): string | undefined {
  if (!closes || !DateTime.local().setZone(tz).isValid) return undefined;
  const at = toInstant(closes, tz, 'end');
  if (at <= now) return 'This date has passed. Is the year right?';
  if (!starts) return undefined;
  // Closing on the day it starts is normal; only two times can say that it is too late.
  const late = closes.length > 10 && starts.length > 10 ? closes > starts : closes.slice(0, 10) > starts.slice(0, 10);
  return late ? 'Registration closes after the event starts. Is that right?' : undefined;
}
