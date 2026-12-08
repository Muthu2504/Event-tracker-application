import { DateTime } from 'luxon';
import { toInstant } from './dates';
import type { EventRecord, LocalDateTime } from './types';

export type Tone = 'neutral' | 'info' | 'warning' | 'danger' | 'closed' | 'none';

const DAY = 24 * 60 * 60 * 1000;

export function urgencyOf(
  close: LocalDateTime | null,
  eventTz: string,
  userTz: string,
  now: Date,
): { tone: Tone; label: string; short: string; srLabel: string } {
  if (!close) return { tone: 'none', label: 'Add deadline', short: 'Add deadline', srLabel: 'No registration deadline. Add one' };

  const instant = toInstant(close, eventTz, 'end');
  const left = instant.getTime() - now.getTime();
  if (left <= 0) return { tone: 'closed', label: 'Closed', short: 'Closed', srLabel: 'Registration is closed' };

  const closes = DateTime.fromJSDate(instant, { zone: userTz }).setLocale('en-US');
  const today = DateTime.fromJSDate(now, { zone: userTz }).startOf('day');
  const days = Math.round(closes.startOf('day').diff(today, 'days').days);

  if (left < DAY) {
    const day = days === 0 ? 'today' : 'tomorrow';
    const time = closes.toFormat(closes.minute === 0 ? 'h a' : 'h:mm a');
    return { tone: 'danger', label: `Closes ${day}, ${time}`, short: days === 0 ? 'Today' : 'Tomorrow', srLabel: `Registration closes ${day} at ${time}` };
  }

  const unit = days === 1 ? 'day' : 'days';
  const srLabel = `Registration closes in ${days} ${unit}`;
  const short = `${days} ${unit} left`;
  if (days > 14) return { tone: 'neutral', label: `Closes ${closes.toFormat('LLL d')}`, short, srLabel };
  return { tone: days <= 3 ? 'warning' : 'info', label: short, short, srLabel };
}

export function isClosingSoon(e: EventRecord, now: Date): boolean {
  if (!e.registrationClose || (e.status !== 'saved' && e.status !== 'interested')) return false;
  const left = toInstant(e.registrationClose, e.timezone, 'end').getTime() - now.getTime();
  return left > 0 && left <= 7 * DAY;
}
