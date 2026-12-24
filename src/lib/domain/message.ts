import { guessType, type PageInfo } from './page-info';
import { DEADLINE, datesFor, heedBefore, noteFor, readText, stamp, timeAt, withYear } from './page-text';
import { isHttpUrl } from './url';

/** Chats, maps and call links are not the event's page. */
const NOT_A_PAGE = /(^|\.)(whatsapp\.com|wa\.me|t\.me|telegram\.me|zoom\.us|meet\.google\.com|teams\.microsoft\.com|maps\.app\.goo\.gl|maps\.google\.com|goo\.gl|instagram\.com|facebook\.com|twitter\.com|x\.com|youtube\.com|youtu\.be)$/i;
const BARE = /^\W*((?:[a-z0-9-]{1,63}\.){1,6}[a-z]{2,20}\/\S+)$/i;

/** The link in one word of the text. Looking word by word keeps a very long message quick. */
function linkInWord(word: string): string | undefined {
  if (word.length > 2000) return undefined;
  const at = word.search(/https?:\/\//i);
  const raw = at >= 0 ? word.slice(at) : BARE.exec(word)?.[1];
  if (!raw) return undefined;
  const link = (at >= 0 ? raw : `https://${raw}`).replace(/[.,;:!?)\]}*_~'"<>”’]+$/, '');
  return isHttpUrl(link) ? link : undefined;
}
export const linkIn = (text: string) =>
  text.split(/\s+/).map(linkInWord).find((link) => link && !NOT_A_PAGE.test(new URL(link).hostname));

/** One plain line for each line of the message: no chat stamps, bold marks, bullets or emoji. */
function plainLines(text: string): string[] {
  return text.split(/\r?\n/).map((line) => line
    .replace(/^\s*\[?\d{1,2}[/.]\d{1,2}[/.]\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]m)?\]?\s*(?:-\s*)?[^:\n]{1,40}:\s/i, '') // "[12/01/27, 6:05 pm] Asha: "
    .replace(/^>+\s*/, '')
    .replace(/\S+/g, (word) => (linkInWord(word) ? ' ' : word))
    .replace(/^\W*[📅🗓📆]\uFE0F?[\s*_]*(?=\d|[a-z]{3,9}\b)(?!(?:event|date|when|time|last|reg|apply|appl|dead|sub|start)\w*)/iu, 'Date: ')
    .replace(/^\W*📍[\s*_]*(?!(?:venue|location|where|place)\b)/iu, 'Venue: ')
    .replace(/[*~`]|(?<![\p{L}\d])_|_(?![\p{L}\d])/gu, '')
    .replace(/[\p{Extended_Pictographic}\u200b-\u200f\uFE0F\u20E3]/gu, ' ')
    .replace(/^[\s•●▪➡→–—>-]+/, '')
    .replace(/\s+/g, ' ').trim()).filter(Boolean);
}

const LABEL = /^(?:[\p{L} /&]{2,30})\s*[:–—-]\s/u;
const OPENING = /^(?:hi|hello|hey|dear|greetings|good (?:morning|afternoon|evening)|register|registrations?|apply|applications?|join|we|you|please|last|deadline|free|date|when|time|venue|where|location|from|to|sent|fwd|forwarded|how (?:are|is|was|do|did|about)|(?:are|can|could|did|do|will) you|ok|okay|thanks|thank you|check (?:this|it))\b/i;
const DATE = /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b|\b\d{1,2}(?:st|nd|rd|th)? (?:of )?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2}\b/i;

/** A name is only taken from a subject line, or, when the message is about an event, a short line that reads like a heading. */
function titleIn(lines: string[], aboutEvent: boolean): string | undefined {
  const subject = lines.map((l) => /^subject\s*:\s*(.+)$/i.exec(l)?.[1]).find(Boolean);
  if (subject) return subject.replace(/^(?:(?:re|fwd?)\s*:\s*)+/i, '').slice(0, 300) || undefined;
  if (!aboutEvent) return undefined;
  const headings = lines.slice(0, 6).filter((l) =>
    l.length >= 4 && l.length <= 80 && /\p{L}{2}/u.test(l) && !LABEL.test(`${l} `) && !OPENING.test(l) && !/[.?,]$/.test(l));
  return (headings.find((l) => guessType(l)) ?? headings[0])?.replace(/!+$/, '').trim();
}

/** The one value written after a name such as "Venue:", when there is only one. */
function valueOf(lines: string[], name: RegExp): string | undefined {
  const all = new Set(lines.map((l) => name.exec(l)?.[1]?.trim()).filter((v): v is string => !!v));
  return all.size === 1 ? [...all][0].slice(0, 300) : undefined;
}

/**
 * What a pasted message or email says about an event, and the event's link if it has one.
 * Runs where it is called and sends nothing anywhere.
 */
export function readMessage(message: string, now: Date, { dayFirst = true } = {}): { info: PageInfo; link?: string } {
  const text = message.slice(0, 20_000);
  const lines = plainLines(text);
  const facts = readText(lines, now, undefined, undefined, dayFirst);
  const link = linkIn(text);
  const info: PageInfo = {};
  const sources: NonNullable<PageInfo['sources']> = {};
  const from = (found: { quote: string; early?: true }) => noteFor('From your message', found);

  if (facts.eventStart) {
    let { value } = facts.eventStart;
    // "Date: 10 April" with "Time: 10 AM" on a line of its own.
    const time = value.length === 10 ? valueOf(lines, /^(?:time|timings?)\s*[:–—-]\s*(.+)$/i) : undefined;
    const clock = time ? timeAt(time) : null;
    if (clock) clock.zone ??= timeAt(time!.split(/\s*(?:-|–|—|\bto\b)\s*/i)[1] ?? '')?.zone; // "10 AM - 1 PM IST"
    // "Date:" was ours when the message only had a calendar emoji.
    const quote = /\bdates?[\s*_]*[:–—-]/i.test(text) ? facts.eventStart.quote : facts.eventStart.quote.replace(/^Date: /, '');
    if (clock) value = stamp(value, clock);
    info.eventStart = value;
    info.eventEnd = facts.eventEnd;
    sources.eventStart = from({ quote: clock ? `${quote}, ${time!.slice(0, 40)}` : quote });
  }
  // A bare "Deadline: 12 Jan" is the registration, unless the message also talks about submitting.
  let closes = facts.registrationClose;
  if (!closes && !facts.submissionDeadline && !/\bsubmi/i.test(text)) {
    const bare = datesFor(lines, DEADLINE, dayFirst);
    const date = bare.length === 1 && !bare[0].read.to ? withYear(bare[0].read.from, now.toISOString().slice(0, 10), info.eventStart) : null;
    if (date && !(info.eventStart && date > info.eventStart.slice(0, 10))) closes = heedBefore({ value: stamp(date, bare[0].read.clock), quote: bare[0].quote });
  }
  if (closes) {
    info.registrationClose = closes.value;
    sources.registrationClose = from(closes);
  }
  if (facts.submissionDeadline) {
    info.submissionDeadline = facts.submissionDeadline.value;
    sources.submissionDeadline = from(facts.submissionDeadline);
  }
  if (facts.fee) Object.assign(info, { feeType: facts.fee.type, feeAmount: facts.fee.amount, currency: facts.fee.currency });

  const place = valueOf(lines, /^(?:venue|location|where|place)\s*[:–—-]\s*(.+)$/i);
  const mode = valueOf(lines, /^(?:mode|format)\s*[:–—-]\s*(.+)$/i) ?? place ?? '';
  if (/\bhybrid\b/i.test(mode)) info.mode = 'hybrid';
  else if (/^(?:online|virtual)\b/i.test(mode)) info.mode = 'online';
  else if (/^(?:offline|in[- ]person)\b/i.test(mode)) info.mode = 'offline';
  if (place && !/^(?:online|virtual|hybrid|zoom|google meet|tba|tbd)\b/i.test(place)) info.location = place;
  info.organizer = valueOf(lines, /^(?:organi[sz]ed by|organi[sz]ers?|hosted by)\s*[:–—-]?\s*(.+)$/i);
  // Small talk has short lines too, so something has to say that this is an event.
  const aboutEvent = !!(link || Object.keys(sources).length || info.feeType || info.location || info.organizer)
    || lines.some((l) => DATE.test(l) || guessType(l));
  info.title = titleIn(lines, aboutEvent);
  if (info.title) info.type = guessType(info.title);
  if (Object.keys(sources).length) info.sources = sources;
  return { info: Object.fromEntries(Object.entries(info).filter(([, v]) => v !== undefined)) as PageInfo, link };
}
