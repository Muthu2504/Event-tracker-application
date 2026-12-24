import { guessType, type PageInfo } from './page-info';
import { dateIn, DEADLINE, datesFor, datesIn, heedBefore, noteFor, readText, stamp, timeAt, withYear } from './page-text';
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
  // "Name | Register by 15 Jan | Venue: Hall" is three lines, but "12 Jan | 7 PM" is one.
  return text.split(/\r?\n|\s\|\s(?!\s*(?:\d{1,2}(?:[:.]\d{2})?\s*[ap]\.?m\b|\d{1,2}:\d{2}|time\b))/i).map((line) => line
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

/** Says what kind of message it is, not what the event is called. */
const NOT_THE_NAME = /^(?:call for|calling|bring|don['’]t|come|save the date|use (?:the )?code|last chance|reminder|limited (?:seats|spots)|early[- ]?bird)\b|\b(?:begins|starts|ends|kicks off|is held|check (?:this|it) out)\b|\b(?:team|alert|presents?)$|\b(?:use|with) code\b|[?]\s/i;
const LABEL = /^(?:event |reg(?:istration)? |entry |prize |contact |guest |chief )?(?:themes?|topics?|speakers?|venue|dates?|days?|time|timings?|when|where|entry|fees?|reg\w*|prizes?|mode|format|organi[sz]\w*|hosts?|hosted by|contact|call|links?|website|rsvp|eligibility|note|age|location|place|platform|rounds?|finals?|last|deadline|submissions?|teams?|duration|cost|price|tickets?|phone|e-?mail|from|to|subject|rules?|agenda|language|level|seats|instructors?|mentors?|guests?|by|info|details|starts?|ends?|results?|dress code|what|who|why|how|p\.?s)\b[^:–—-]{0,25}[:–—-]\s/i;
const KIND = /^(?:(?:virtual|online|free|live)\s+)?(?:webinar|workshop|hackathon|meetup|conference|talk|masterclass|competition|contest|event)\s*[:–—-]\s*(?=\S)/i;
const OPENING = /^(?:hi|hello|hey|dear|greetings|good (?:morning|afternoon|evening)|register|registrations?|apply|applications?|join|we|you|guys|folks|everyone|team|regards|warm regards|best|cheers|sincerely|online|offline|virtual|hybrid|please|last|deadline|free(?= (?:entry|registration|admission|to|for|food|passes)\b|[^\w\s]|$)|date|when|time|venue|where|location|from|to|sent|fwd|forwarded|how (?:are|is|was|do|did|about)|(?:are|can|could|did|do|will) you|ok|okay|thanks|thank you|check (?:this|it))\b/i;
const DATE = /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b|\b\d{1,2}(?:st|nd|rd|th)? (?:of )?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2}(?:st|nd|rd|th)?\b|\b20\d\d-\d{2}-\d{2}\b/i;

/** What a line says besides dates, days and times. A line that is only a date has next to nothing left. */
function besidesDate(line: string): string {
  const date = dateIn(line, true);
  return (date ? `${line.slice(0, date.at)} ${line.slice(date.at + date.length)}` : line)
    .replace(/\b\d{1,2}(?:[:.]\d{2})?\s*[ap]\.?m\b\.?|\b\d{1,2}:\d{2}\b/gi, ' ')
    .replace(/\b(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\b|\b(?:to|from|till|until|onwards?|at|on|ist|noon|midnight)\b/gi, ' ')
    .replace(/[^\p{L}]+/gu, ' ').trim();
}

const INVITES = /(?:^|\b)(?:join(?: us)?(?: (?:for|at|in))?|you(?:['’]re| are) (?:cordially )?invited to|we(?:['’]re| are) (?:hosting|organi[sz]ing|(?:happy|excited|thrilled) to (?:host|announce|present))|announcing|introducing|presenting|welcome to|\bpresents|\b(?:at|for|to|that) our|invite you to|(?:registrations?|applications?) (?:(?:is |are )?(?:now )?open )?for)\s+(?:the |an? |our )?(?:(?:opening|launch) of )?(?:the )?['‘“"]?(.{4,120})/i;
const NOT_A_NAME = /^(?:zoom|google meet|(?:microsoft )?teams|whatsapp|telegram|discord|slack|meeting|group|link|here|now|today|tomorrow)\b/i;
/** The name in "Join Craft Night!" or "We are hosting Figma Friends on Saturday". Names start with a capital; "join the group" does not. */
function invitedTo(line: string): string | undefined {
  const name = INVITES.exec(line)?.[1]
    .split(/\s+(?:on|from|this|next)\s+(?=\d|the \d|(?:mon|tue|wed|thu|fri|sat|sun|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))|\s+at\s+(?=\d)|[!?,|(]|\s+(?:to be held|takes place|starts?|begins?|(?:is|are) (?:now )?open)\b|\.(?:\s|$)|\s[-–—]\s/i)[0].replace(/['’”"]+$/, '').trim();
  return name && name.length >= 4 && name.length <= 80 && /^[\p{Lu}\d]/u.test(name) && !NOT_A_NAME.test(name) ? name : undefined;
}
/** "Craft Night, 15 Jan 2027" is called Craft Night. */
function withoutDate(name: string): string {
  const date = dateIn(name, true);
  const before = date && name.slice(0, date.at).replace(/(?:\s+(?:on|from|at|(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?)|[\s,(|:–—-])+$/i, '').trim();
  return before && before.length >= 4 ? before : name;
}
/** Drops what is said about the event after its name. */
const nameOnly = (name: string) => withoutDate(name).replace(KIND, '')
  .replace(/^(?:free\s+|invitation(?:\s*:|\s+to)\s+)/i, '').replace(/\s*[-–—|:]\s*(?:tickets?|seats?|book|register)\b.*$/i, '').replace(/\s+(?:this|next|on|coming)\s+(?:mon|tue|wed|thu|fri|sat|sun|week)\w*!*$/i, '')
  .replace(/\s*[-–—|:]\s*(?:applications?|registrations?|rsvps?)\s+(?:is |are )?(?:now )?(?:open|live)\b.*$/i, '')
  .replace(/\s+is (?:back|here)!*$/i, '').replace(/!+$/, '').trim();

/** Words that say a date is for something other than the event itself. */
const NOT_START = /\b(?:before|until|till|deadlines?|last (?:date|day)|due|clos(?:es?|ed|ing)|submi\w*|results?|winners?|notifications?|announce[sd]?|opens?|early[- ]?bird|posted|published|updated|sent|wrote)\b|\bby (?:the )?(?:\d|(?:mon|tue|wed|thu|fri|sat|sun|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))/i;
const NAMES_OTHER = /\b(?:registrations?|applications?|submissions?|entries|results?|winners?)\s+(?:will\s+)?(?:be\s+)?(?:open|clos|end|start|due|announce)|\bdeadline|\blast (?:date|day)|\bdue date/i;

const REG_LABEL = /^(?:registrations?|applications?)(?=\s*[:–—-])/gi;
const BYGONE = /\b(?:last|previous|past|held|since|founded|established|born|on .{0,40}said)\b/i;
const OWN_WORDS = /\b(?:finals?|round \d|semi-?finals?|orientation)\b/i;

interface Lone { value: string; to?: string; quote: string; /** It may be about something else, or be one of several. */ unsure: boolean }
/** Dates nobody put a word to, such as "15 Jan 2027, 6 PM" under the name. */
function loneDates(lines: string[], today: string, dayFirst: boolean): Lone[] {
  const found: Lone[] = [];
  // An old invitation: kept, so the form can say that it is over.
  const past: Lone[] = [];
  lines.slice(0, 80).forEach((line, i) => {
    const nearby = [lines[i - 1], lines[i + 1]].some((l) => l && l.length < 60 && NAMES_OTHER.test(l) && !DATE.test(l));
    for (const part of line.split(/(?<=[.!?;])\s+(?!\d)/)) {
      if (part.length > 300 || !DATE.test(part)) continue;
      const dates = datesIn(part, dayFirst);
      if (part.search(REG_LABEL) === 0) continue; // search, as test() would remember its place
      const other = NOT_START.test(part);
      if (other && dates.length < 2) continue;
      for (const read of dates) {
        // Next to a deadline in the same sentence, only the date the deadline words do not lead to.
        if (other && NOT_START.test(`${part.slice(Math.max(0, read.at - 24), read.at)}1`)) continue;
        const words = part.slice(read.at, read.at + read.length);
        if (/\bmay\b/.test(words) && !read.from.y) continue; // "only 25 may attend"
        const to = read.to && withYear(read.to, today);
        const from = withYear({ ...read.from, y: read.from.y ?? (to ? +to.slice(0, 4) : undefined) }, today);
        const gone = !!from && (to ?? from) < today;
        if (!from || (gone ? !read.from.y && !read.to?.y || BYGONE.test(part) : from < today && !to)) continue;
        (gone ? past : found).push({
          value: stamp(from, read.clock), to: to && to >= from ? to : undefined,
          quote: part.slice(0, 120).trim().replace(/[.,;!]+$/, ''),
          unsure: nearby || dates.length > 1 || OWN_WORDS.test(part),
        });
      }
    }
  });
  return found.length ? found : past;
}

/** A name is only taken from a subject line, or, when the message is about an event, a short line that reads like a heading. */
function titleIn(lines: string[], aboutEvent: boolean): string | undefined {
  const subject = lines.map((l) => /^subject\s*:\s*(.+)$/i.exec(l)?.[1]).find(Boolean);
  if (subject) return nameOnly(subject.replace(/^(?:(?:re|fwd?)\s*:\s*)+/i, '')).slice(0, 300) || undefined;
  if (!aboutEvent) return undefined;
  // "We're back! Pecha Kucha Night" leaves the name.
  const headings = lines.slice(0, 8).map((l) => l.replace(/^(?:we['’]re back|(?:hey|hi|hello)\b[^!.?]{0,24})!\s+/i, '')).filter((l) => {
    const date = dateIn(l, true) ?? datesIn(l, true)[0];
    return !date || besidesDate(l.slice(0, date.at).replace(/^\p{L}+\s*[:–—-]\s*$/u, '')).length >= 3; // a line that opens with its date is about the date
  }).filter((l) =>
    l.length >= 4 && l.length <= 80 && /\p{L}{2}/u.test(l) && (KIND.test(l) || (!LABEL.test(`${l} `) && !OPENING.test(l))) && !NOT_THE_NAME.test(l) && !INVITES.test(l) && !/[.?,]$/.test(l)
    && besidesDate(l).length >= 3);
  const name = lines.slice(0, 8).map(invitedTo).find(Boolean) ?? headings.find((l) => guessType(l)) ?? headings[0];
  return name && nameOnly(name);
}

/** The one value written after a name such as "Venue:", when there is only one. */
function valueOf(lines: string[], name: RegExp): string | undefined {
  const all = new Set(lines.map((l) => name.exec(l)?.[1]?.trim()).filter((v): v is string => !!v));
  return all.size === 1 ? [...all][0].slice(0, 300) : undefined;
}

/** A date that may be the start. The person is asked, and nothing is filled in. */
export interface Ask { value: string; quote: string }

/**
 * What a pasted message or email says about an event, and the event's link if it has one.
 * Runs where it is called and sends nothing anywhere.
 */
export function readMessage(message: string, now: Date, { dayFirst = true } = {}): { info: PageInfo; link?: string; ask?: Ask } {
  const text = message.slice(0, 20_000);
  const lines = plainLines(text);
  const facts = readText(lines, now, undefined, undefined, dayFirst);
  const link = linkIn(text);
  const info: PageInfo = {};
  const sources: NonNullable<PageInfo['sources']> = {};
  const from = (found: { quote: string; early?: true }) => noteFor('From your message', found);

  const timeLine = (date: string) => {
    const time = date.length > 10 ? undefined
      : valueOf(lines, /^(?:time|timings?)\s*[:–—-]\s*(.+)$/i) ?? valueOf(lines, /^(\d{1,2}(?:[:.]\d{2})?\s*[ap]\.?m\b.*)$/i);
    const clock = time ? timeAt(time) : null;
    if (clock) clock.zone ??= timeAt(time!.split(/\s*(?:-|–|—|\bto\b)\s*/i)[1] ?? '')?.zone; // "10 AM - 1 PM IST"
    return { time, clock };
  };

  if (facts.eventStart) {
    let { value } = facts.eventStart;
    // "Date: 10 April" with "Time: 10 AM" on a line of its own.
    const { time, clock } = timeLine(value);
    // "Date:" was ours when the message only had a calendar emoji.
    const quote = /\bdates?[\s*_]*[:–—-]/i.test(text) ? facts.eventStart.quote : facts.eventStart.quote.replace(/^Date: /, '');
    if (clock) value = stamp(value, clock);
    info.eventStart = value;
    info.eventEnd = facts.eventEnd;
    sources.eventStart = from({ quote: clock ? `${quote}, ${time!.slice(0, 40)}` : quote });
  }
  let ask: Ask | undefined;
  if (!info.eventStart) {
    const taken = [facts.registrationClose, facts.submissionDeadline].map((f) => f?.value.slice(0, 10));
    const lone = loneDates(lines, now.toISOString().slice(0, 10), dayFirst).filter((d) => !taken.includes(d.value.slice(0, 10)));
    const best = lone.find((d) => !d.unsure && d.value.length > 10) ?? lone.find((d) => !d.unsure) ?? lone[0];
    const agreed = lone.every((d) => d.value.slice(0, 10) === best.value.slice(0, 10));
    const afterClosing = !taken[0] || (best && best.value.slice(0, 10) >= taken[0]);
    if (best && agreed && !best.unsure && afterClosing) {
      const { time, clock } = timeLine(best.value);
      info.eventStart = clock ? stamp(best.value, clock) : best.value;
      info.eventEnd = best.to;
      sources.eventStart = from({ quote: clock ? `${best.quote}, ${time!.slice(0, 40)}` : best.quote });
    } else if (best) ask = { value: best.value, quote: best.quote };
  }
  // A bare "Deadline: 12 Jan" is the registration, unless the message also talks about submitting.
  let closes = facts.registrationClose;
  if (!closes && !facts.submissionDeadline && !/\bsubmi/i.test(text)) {
    const bare = datesFor(lines, DEADLINE, dayFirst);
    const date = bare.length === 1 && !bare[0].read.to ? withYear(bare[0].read.from, now.toISOString().slice(0, 10), info.eventStart) : null;
    if (date && !(info.eventStart && date > info.eventStart.slice(0, 10))) closes = heedBefore({ value: stamp(date, bare[0].read.clock), quote: bare[0].quote });
  }
  // "Registration: 1 Jan - 15 Jan" closes on the second date.
  const period = closes ? [] : datesFor(lines, REG_LABEL, dayFirst);
  const last = period.length === 1 && period[0].read.to && withYear(period[0].read.to, now.toISOString().slice(0, 10), info.eventStart);
  if (last) closes = { value: last, quote: period[0].quote };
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
  return { info: Object.fromEntries(Object.entries(info).filter(([, v]) => v !== undefined)) as PageInfo, link, ...(ask && { ask }) };
}
