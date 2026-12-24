import { DateTime } from 'luxon';

/** 'YYYY-MM-DD', 'YYYY-MM-DDTHH:mm', or the latter with an offset such as '+05:30' when the page names a time zone. */
export type PageDate = string;
export interface Found { value: PageDate; quote: string; /** It said "before" this day, so the value is the day before. */ early?: true }
export interface TextFacts {
  registrationClose?: Found;
  submissionDeadline?: Found;
  eventStart?: Found;
  eventEnd?: PageDate;
  /** The dates in the page's data turned out to be its registration period, not the event. */
  periodIsRegistration?: boolean;
  fee?: { type: 'free' | 'paid'; amount?: string; currency?: string };
}

const INLINE = new Set(['a', 'abbr', 'b', 'bdi', 'cite', 'code', 'em', 'font', 'i', 'mark', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'wbr']);
const SKIP = ['script', 'style', 'noscript', 'template', 'svg'];

/** The words of a page, one line for each block. Scans once, so a strange page cannot make it slow. */
export function linesOf(html: string, decode: (text: string) => string): string[] {
  const lower = html.toLowerCase();
  let out = '';
  let at = 0;
  while (at < html.length && out.length < 300_000) {
    const open = html.indexOf('<', at);
    if (open < 0) { out += html.slice(at); break; }
    out += html.slice(at, open);
    if (html.startsWith('<!--', open)) {
      const end = html.indexOf('-->', open);
      if (end < 0) break;
      at = end + 3;
      continue;
    }
    const close = html.indexOf('>', open);
    if (close < 0) break;
    const name = /^<\/?([a-z][a-z0-9-]*)/.exec(lower.slice(open, open + 30))?.[1];
    at = close + 1;
    if (name && SKIP.includes(name) && html[open + 1] !== '/') {
      const end = lower.indexOf(`</${name}`, at);
      if (end < 0) break;
      at = end;
    }
    out += name && INLINE.has(name) ? ' ' : '\n';
  }
  return decode(out).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

const MONTHS = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const MONTH_KEYS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAY = '(\\d{1,2})(?:st|nd|rd|th)?';
const YEAR = '(?:,?\\s*(20\\d\\d|[\'’]\\d\\d)\\b)?';
const yearOf = (text?: string) => (text ? +text.slice(-2) + 2000 : undefined);
const TO = '\\s*(?:-|–|—|to)\\s*';
/** "6 & 7 Feb", "6, 7 and 8 Feb". */
const DAYS = `(?:(?:\\s*,\\s*\\d{1,2}(?:st|nd|rd|th)?)*\\s*,?\\s*(?:&|and)\\s*|${TO})`;
/** "Feb 6 & 7, 2027", but not "Feb 6 and 20 seats". */
const DAYS_AFTER = `(?:${TO}|\\s*(?:&|and)\\s*(?=\\d{1,2}(?:st|nd|rd|th)?\\s*(?:$|[,.;|(]|20\\d\\d|['’]\\d\\d)))`;
const DAY_FIRST = new RegExp(`^${DAY}(?:${DAYS}${DAY})?\\s*(?:of\\s+)?(${MONTHS})\\b\\.?${YEAR}`, 'i');
const MONTH_FIRST = new RegExp(`^(${MONTHS})\\b\\.?\\s*${DAY}(?![\\d:])(?:${DAYS_AFTER}${DAY}(?![\\d:]|\\s*[ap]\\.?m))?${YEAR}`, 'i');
const ISO = /^(20\d\d)-(\d{2})-(\d{2})(?!\d)/;
const NUMERIC = /^(\d{1,2})[/.-](\d{1,2})[/.-](20\d\d|\d\d)\b(?![/.-]\d)/;

/** What may stand between the words and the date. Anything else, such as "soon", means the date is about something else. */
const LINK = /^(?:[\s:|•·,()–—-]|(?:is|are|on|by|at|before|until|till|the|date|deadline|latest|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs?(?:day)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\b\.?)*/i;
const TIME = /^(?:(\d{1,2})(?:[:.](\d{2}))?\s*([ap])\.?m\b\.?|(\d{1,2}):(\d{2})(?!\d)(?:\s*(?:hrs|hours|h)\b)?|(midnight|noon)\b)/i;

const ZONES: Record<string, string> = {
  IST: 'UTC+5:30', UTC: 'UTC', GMT: 'UTC', BST: 'UTC+1', CET: 'UTC+1', CEST: 'UTC+2', EET: 'UTC+2', EEST: 'UTC+3', GST: 'UTC+4',
  SGT: 'UTC+8', JST: 'UTC+9', KST: 'UTC+9', AEST: 'UTC+10', AEDT: 'UTC+11', AOE: 'UTC-12',
  EST: 'UTC-5', EDT: 'UTC-4', CST: 'UTC-6', CDT: 'UTC-5', MST: 'UTC-7', MDT: 'UTC-6', PST: 'UTC-8', PDT: 'UTC-7',
  ET: 'America/New_York', CT: 'America/Chicago', MT: 'America/Denver', PT: 'America/Los_Angeles',
};

interface Day { y?: number; m: number; d: number }
interface Read { from: Day; to?: Day; length: number }

/** `dayFirst`: the reader writes 3/4 for 3 April. Without it, a date that could be either is left alone. */
function dayAt(text: string, dayFirst = false): Read | null {
  const month = (name: string) => MONTH_KEYS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
  let m = DAY_FIRST.exec(text);
  if (m) {
    const [y, mo] = [yearOf(m[4]), month(m[3])];
    return { from: { y, m: mo, d: +m[1] }, to: m[2] ? { y, m: mo, d: +m[2] } : undefined, length: m[0].length };
  }
  m = MONTH_FIRST.exec(text);
  if (m) {
    const [y, mo] = [yearOf(m[4]), month(m[1])];
    return { from: { y, m: mo, d: +m[2] }, to: m[3] ? { y, m: mo, d: +m[3] } : undefined, length: m[0].length };
  }
  m = ISO.exec(text);
  if (m) return { from: { y: +m[1], m: +m[2], d: +m[3] }, length: m[0].length };
  m = NUMERIC.exec(text);
  if (m) {
    const [a, b] = [+m[1], +m[2]];
    if (!dayFirst && (m[3].length === 2 || (a <= 12 && b <= 12 && a !== b))) return null; // 3/4 is March or April
    const day = a > 12 || (dayFirst && b <= 12);
    return { from: { y: +m[3] % 100 + 2000, m: day ? b : a, d: day ? a : b }, length: m[0].length };
  }
  return null;
}

export function timeAt(text: string): { time: string; zone?: string; length: number } | null {
  const m = TIME.exec(text);
  if (!m) return null;
  let time: string;
  if (m[6]) time = m[6].toLowerCase() === 'noon' ? '12:00' : '23:59';
  else {
    const hour = m[3] ? (+m[1] % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0) : +m[4];
    const minute = +(m[3] ? m[2] ?? 0 : m[5]);
    if ((m[3] && (+m[1] < 1 || +m[1] > 12)) || hour > 23 || minute > 59) return null;
    time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  }
  const z = /^\s*\(?\s*(?:(?:UTC|GMT)\s*([+-]\d{1,2})(?::?([0-5]\d))?|([A-Za-z]{2,4})\b)/.exec(text.slice(m[0].length));
  const zone = z?.[1] ? `UTC${z[1]}${z[2] ? `:${z[2]}` : ''}` : z?.[3] && (z[3] === z[3].toUpperCase() || z[3] === 'AoE') ? ZONES[z[3].toUpperCase()] : undefined;
  return { time, zone, length: m[0].length + (zone ? z![0].length : 0) };
}

const iso = (y: number, day: Day) => {
  const at = DateTime.utc(y, day.m, day.d);
  return at.isValid ? at.toFormat('yyyy-MM-dd') : null;
};

/** Without a year: the last one before the event starts, or else a day in the coming months. */
export function withYear(day: Day, today: string, start?: string): string | null {
  if (day.y) return iso(day.y, day);
  if (start) {
    const year = +start.slice(0, 4);
    const same = iso(year, day);
    return same && same <= start.slice(0, 10) ? same : iso(year - 1, day);
  }
  const year = +today.slice(0, 4);
  const limit = DateTime.fromISO(today).plus({ months: 8 }).toFormat('yyyy-MM-dd');
  return [iso(year, day), iso(year + 1, day)].find((d) => d && d >= today && d <= limit) ?? null;
}

export function stamp(date: string, clock: { time: string; zone?: string } | null): PageDate {
  if (!clock) return date;
  if (!clock.zone) return `${date}T${clock.time}`;
  return DateTime.fromISO(`${date}T${clock.time}`, { zone: clock.zone }).toFormat("yyyy-MM-dd'T'HH:mmZZ");
}

const BEFORE = /(?<!\bor )\bbefore[\s:]+(?:the\s+)?(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+)?(?=\d|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))/i;
/** "Before 22 January" leaves the 21st as the last safe day. "On or before", or a time on that day, does not. */
export function heedBefore(found: Found): Found {
  if (found.value.length > 10 || !BEFORE.test(found.quote)) return found;
  return { ...found, value: DateTime.fromISO(found.value, { zone: 'utc' }).minus({ days: 1 }).toFormat('yyyy-MM-dd'), early: true };
}
/** What stands under a date that was filled in, so it can be checked. */
export const noteFor = (from: string, { quote, early }: Pick<Found, 'quote' | 'early'>) =>
  `${from}: “${quote}”.${early ? ' We used the day before.' : ''}`;

interface Dated { from: Day; to?: Day; clock: { time: string; zone?: string } | null; length: number }

/** A date right at the start of the text, with a time on either side of it. */
function readDate(text: string, dayFirst = false): Dated | null {
  let at = LINK.exec(text)![0].length;
  let clock = timeAt(text.slice(at));
  if (clock) {
    at += clock.length;
    at += LINK.exec(text.slice(at))![0].length;
  }
  const day = dayAt(text.slice(at), dayFirst);
  if (!day) return null;
  at += day.length;
  let to = day.to;
  if (!to) {
    const gap = new RegExp(`^${TO}`, 'i').exec(text.slice(at));
    const other = gap && dayAt(text.slice(at + gap[0].length), dayFirst);
    if (other) {
      to = other.from;
      at += gap[0].length + other.length;
      if (to.y) day.from.y ??= day.from.m > to.m ? to.y - 1 : to.y; // 30 Dec to 2 Jan 2027
    }
  }
  if (!clock) {
    let gap = LINK.exec(text.slice(at))![0].length;
    gap += /^from\s+/i.exec(text.slice(at + gap))?.[0].length ?? 0; // "30 Jan from 10am"
    clock = timeAt(text.slice(at + gap));
    if (clock) at += gap + clock.length;
  }
  return { from: day.from, to, clock, length: at };
}

/** Every date in a line, wherever it stands. */
export function datesIn(text: string, dayFirst = false): (Dated & { at: number })[] {
  const found: (Dated & { at: number })[] = [];
  for (let i = 0; i < text.length; i++) {
    if (i && /[\p{L}\p{N}/.-]/u.test(text[i - 1])) continue; // not in the middle of a word or number
    const read = readDate(text.slice(i), dayFirst);
    if (!read) continue;
    found.push({ ...read, at: i });
    i += read.length;
  }
  return found;
}
/** The one date in a few words copied from somewhere. None when there are two. */
export function dateIn(text: string, dayFirst = false): (Dated & { at: number }) | null {
  const all = datesIn(text, dayFirst);
  return all.length === 1 ? all[0] : null;
}

const WHO = '(?:registrations?|applications?|entries|rsvps?|sign[- ]?ups?|enrol?lments?|ticket sales?)';
const REGISTRATION = new RegExp([
  `\\b${WHO}\\s+(?:will\\s+)?(?:be\\s+)?(?:close[sd]?|closing|ends?|due|deadline|(?:is |are )?open (?:until|till))\\b`,
  '\\b(?:register|apply|rsvp|sign up|enrol?l)\\s+(?:on or )?(?:by|before|until|till)\\b',
  `\\b(?:last (?:date|day)|deadline) (?:to|for|of) (?:register(?:ing)?|apply(?:ing)?|enrol?l|${WHO})\\b`,
].join('|'), 'gi');
const SUBMISSION = /\b(?:submissions?\s+(?:will\s+)?(?:closes?|closing|ends?|due|deadline)|submit\s+(?:\w+\s+){0,2}(?:on or )?(?:by|before)|(?:last (?:date|day)|deadline) (?:to|for|of) (?:submit|submissions?|submitting))\b/gi;
const START = /^(?:event\s+)?(?:dates?(?:\s*(?:and|&)\s*time)?|when|starts?|begins?|kicks off)\b/gi;
/** A deadline that does not say what for. */
export const DEADLINE = /^(?:deadline|last date|due date)\b/gi;
/** Any line that names a date, to tell "name, then date" lists from "date, then name" ones. */
const NAMES_DATE = /\b(?:registrations?|applications?|entries|submissions?|submit|deadline|event|starts?|begins?|ends?|opens?|closes?|results?|winners?|announce\w*|finals?|last date|when)\b/i;

const isDateLine = (line: string | undefined) => {
  const read = line ? readDate(line, true) : null;
  return !!read && line!.length - read.length < 12;
};
/** In "10 Jan / Registration opens / 12 Jan / Registration closes" the date below a name belongs to the next one. */
function nameComesFirst(lines: string[], i: number): boolean {
  while (isDateLine(lines[i - 1])) {
    if (i < 2 || isDateLine(lines[i - 2]) || !NAMES_DATE.test(lines[i - 2])) return false;
    i -= 2;
  }
  return true;
}

export function datesFor(lines: string[], label: RegExp, dayFirst = false): { read: Dated; quote: string }[] {
  const found: { read: Dated; quote: string }[] = [];
  lines.forEach((line, i) => {
    for (const m of line.matchAll(label)) {
      if (/\b(?:early[- ]?bird|abstract|paper|poster)\b[^.]{0,20}$/i.test(line.slice(0, m.index))) continue;
      const end = m.index + m[0].length;
      const rest = line.slice(end);
      if (LINK.exec(rest)![0].length === rest.length) {
        const read = lines[i + 1] ? readDate(lines[i + 1], dayFirst) : null;
        if (read && nameComesFirst(lines, i)) found.push({ read, quote: `${line.slice(m.index).replace(/[\s:]+$/, '')}: ${lines[i + 1].slice(0, read.length)}` });
      } else {
        const read = readDate(rest, dayFirst);
        if (read) found.push({ read, quote: line.slice(m.index, end + read.length) });
      }
    }
  });
  return found.map((f) => ({ ...f, quote: f.quote.slice(0, 120).trim().replace(/[.,;]+$/, '') }));
}

/** One answer or none: two different dates for the same thing are not ours to choose between. */
function agree(all: Found[]): Found | undefined {
  if (!all.length || new Set(all.map((f) => f.value.slice(0, 10))).size > 1) return undefined;
  const timed = all.filter((f) => f.value.length > 10);
  if (new Set(timed.map((f) => f.value)).size > 1) return { ...timed[0], value: timed[0].value.slice(0, 10) };
  return timed[0] ?? all[0];
}

const SIGNS: Record<string, string> = { '₹': 'INR', rs: 'INR', inr: 'INR', $: 'USD', usd: 'USD', '€': 'EUR', eur: 'EUR', '£': 'GBP', gbp: 'GBP' };
const PAID = /\b(?:fees?|price|cost|tickets?)\s*(?:\([^)]{0,30}\)\s*)?(?:is|are|of|from)?\s*[:–—-]?\s*(₹|rs\b\.?|inr\b|\$|usd\b|€|eur\b|£|gbp\b)\s*(\d[\d,]*(?:\.\d{1,2})?)/i;
const FREE = /\b(?:(?:entry|registration|participation|admission|attendance|event)(?: fees?)?\s*(?:is|:)?\s*free\b(?! of)|(?:fees?|price|cost)\s*:?\s*(?:free|nil)\b)|(?<![\w-]|feel )free (?:entry|registration|admission|participation|to (?:attend|enter|join|register|participate))\b/i;

function feeIn(lines: string[]): TextFacts['fee'] {
  const all = new Map<string, NonNullable<TextFacts['fee']>>();
  for (let i = 0; i < lines.length; i++) {
    // The amount can stand on the line below its name.
    const text = /\b(?:fees?|price|cost)\s*:?$/i.test(lines[i]) && lines[i + 1] ? `${lines[i]} ${lines[i + 1]}` : lines[i];
    const paid = PAID.exec(text);
    if (paid) {
      const amount = paid[2].replace(/,/g, '').replace(/\.00?$/, '');
      const currency = SIGNS[paid[1].toLowerCase().replace('.', '')];
      const amounts = new Set([...text.matchAll(/(?:₹|\brs\b\.?|\binr\b|\$|€|£)\s*(\d[\d,]*)/gi)].map((m) => m[1].replace(/,/g, '')));
      if (amounts.size > 1) all.set('several', { type: 'paid' });
      else if (+amount > 0) all.set(`${currency}${amount}`, { type: 'paid', amount, currency });
      else all.set('free', { type: 'free' });
    } else if (FREE.test(text)) all.set('free', { type: 'free' });
  }
  return all.size === 1 ? [...all.values()][0] : undefined;
}

/** Dates and cost that the page's own words state outright. Unclear wording gives nothing. */
export function readText(lines: string[], now: Date, knownStart?: string, knownEnd?: string, dayFirst = false): TextFacts {
  const today = now.toISOString().slice(0, 10);
  const out: TextFacts = {};

  if (!knownStart) {
    const ranges = datesFor(lines, START, dayFirst).flatMap(({ read, quote }) => {
      const to = read.to && withYear(read.to, today);
      const from = withYear({ ...read.from, y: read.from.y ?? (to ? +to.slice(0, 4) : undefined) }, today);
      return from ? [{ value: stamp(from, read.clock), quote, to: to && to >= from ? to : undefined }] : [];
    });
    out.eventStart = agree(ranges.map(({ value, quote }) => ({ value, quote })));
    if (out.eventStart) out.eventEnd = ranges.find((r) => r.to)?.to;
  }
  const start = knownStart ?? out.eventStart?.value;
  const deadline = (label: RegExp, before?: string) => {
    const all = datesFor(lines, label, dayFirst).flatMap(({ read, quote }) => {
      const date = read.to ? null : withYear(read.from, today, before);
      return date ? [{ value: stamp(date, read.clock), quote }] : [];
    });
    const one = agree(all);
    // "Register before 22 Jan" next to "Last date: 22 Jan" means the 22nd.
    return one && all.every((f) => heedBefore(f).early) ? heedBefore(one) : one;
  };
  const closes = deadline(REGISTRATION, start);
  if (closes && knownStart && closes.value.slice(0, 10) > knownStart.slice(0, 10) && closes.value.slice(0, 10) === knownEnd?.slice(0, 10)) {
    out.registrationClose = closes;
    out.periodIsRegistration = true;
  }
  // A registration after the event has started is about something else.
  if (closes && !(start && closes.value.slice(0, 10) > start.slice(0, 10))) out.registrationClose = closes;
  out.submissionDeadline = deadline(SUBMISSION);
  out.fee = feeIn(lines);
  return out;
}
