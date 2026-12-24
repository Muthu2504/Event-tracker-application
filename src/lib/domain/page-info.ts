import { DateTime } from 'luxon';
import { linesOf, readText, type PageDate, noteFor, type Found } from './page-text';
import type { EventType, FeeType, Mode } from './types';

/** What a page says about itself. Every field is optional: only what the page states is returned. */
export interface PageInfo {
  title?: string;
  organizer?: string;
  description?: string;
  imageUrl?: string;
  type?: EventType;
  mode?: Mode;
  location?: string;
  country?: string;
  eventStart?: PageDate;
  eventEnd?: PageDate;
  registrationClose?: PageDate;
  submissionDeadline?: PageDate;
  feeType?: FeeType;
  feeAmount?: string;
  currency?: string;
  /** Where a date was found, to show next to it. */
  sources?: Partial<Record<'eventStart' | 'registrationClose' | 'submissionDeadline', string>>;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decode(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => safeChar(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => safeChar(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);
}

function safeChar(code: number): string {
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
}

const SUMMARY = 300;

const clean = (text: unknown, max: number): string | undefined => {
  if (typeof text !== 'string') return undefined;
  const value = decode(text).replace(/\s+/g, ' ').trim();
  return value ? value.slice(0, max) : undefined;
};

const absolute = (value: unknown, base: string): string | undefined => {
  const raw = typeof value === 'string' ? value : value && typeof value === 'object' ? (value as { url?: unknown }).url : undefined;
  if (typeof raw !== 'string') return undefined;
  try {
    const url = new URL(decode(raw).trim(), base);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString().slice(0, 2000) : undefined;
  } catch {
    return undefined;
  }
};

/** A date from the page's data, with its clock time and offset. Midnight is how sites write "no time given". */
function dateOf(value: unknown): PageDate | undefined {
  if (typeof value !== 'string') return undefined;
  const match = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?)?/.exec(value.trim());
  if (!match || !DateTime.fromISO(match[1]).isValid) return undefined;
  const [, day, time, offset] = match;
  if (!time || time === '00:00' || !DateTime.fromISO(`${day}T${time}`).isValid) return day;
  if (!offset) return `${day}T${time}`;
  return `${day}T${time}${offset === 'Z' ? '+00:00' : offset.replace(/^(...):?(..)$/, '$1:$2')}`;
}

/** A few lines at most, cut at a word. Addresses and phone numbers of people are left out. */
function summary(text: unknown): string | undefined {
  const value = clean(text, 5000)
    ?.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '')
    .replace(/(?<![\w-])\+?\d(?:[\s-]?\d){9,13}(?![\w-])/g, '')
    .replace(/\s+/g, ' ').trim();
  if (!value || value.length <= SUMMARY) return value || undefined;
  return `${value.slice(0, SUMMARY - 1).replace(/\s+\S*$/, '')}…`;
}

/** Cost and closing date from the tickets a page lists. Several prices are "paid" without an amount. */
function ticketsOf(event: Json): Pick<PageInfo, 'feeType' | 'feeAmount' | 'currency'> & { closes?: PageDate } {
  const offers = ([] as unknown[]).concat(event.offers ?? []).filter((o): o is Json => !!o && typeof o === 'object');
  const closes = offers.map((o) => dateOf(o.availabilityEnds) ?? dateOf(o.validThrough)).filter((d) => d !== undefined).sort().at(-1);
  const prices = offers.map((o) => o.price ?? o.lowPrice).filter((p) => p != null && p !== '').map(Number).filter(Number.isFinite);
  if (event.isAccessibleForFree === true || (prices.length && prices.every((p) => p === 0))) return { feeType: 'free', closes };
  if (!prices.length || prices.includes(0)) return { closes };
  const currency = clean(offers[0].priceCurrency, 10)?.toUpperCase();
  return new Set(prices).size === 1 && currency ? { feeType: 'paid', feeAmount: String(prices[0]), currency, closes } : { feeType: 'paid', closes };
}

function metaTags(html: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = /\b(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase();
    const content = /\bcontent\s*=\s*"([^"]*)"/i.exec(tag)?.[1] ?? /\bcontent\s*=\s*'([^']*)'/i.exec(tag)?.[1];
    if (key && content !== undefined && !found.has(key)) found.set(key, content);
  }
  return found;
}

type Json = Record<string, unknown>;

function jsonLdNodes(html: string): Json[] {
  const nodes: Json[] = [];
  const visit = (value: unknown) => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!value || typeof value !== 'object') return;
    nodes.push(value as Json);
    visit((value as Json)['@graph']);
  };
  for (const match of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      visit(JSON.parse(match[1].trim()));
    } catch {
      // A broken block is ignored; the other sources may still work.
    }
  }
  return nodes;
}

const isEvent = (node: Json) => {
  const types = ([] as unknown[]).concat(node['@type'] ?? []);
  return types.some((t) => typeof t === 'string' && /(^|\/)(\w*Event|Hackathon)$/.test(t));
};

const first = <T>(value: T | T[] | undefined): T | undefined => (Array.isArray(value) ? value[0] : value);

function placeOf(location: unknown): { location?: string; country?: string; online?: boolean } {
  const items = ([] as unknown[]).concat(location ?? []);
  const out: { location?: string; country?: string; online?: boolean } = {};
  for (const item of items) {
    if (typeof item === 'string') {
      out.location ??= clean(item, 300);
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const place = item as Json;
    if (/VirtualLocation/i.test(String(place['@type']))) {
      out.online = true;
      continue;
    }
    const address = place.address;
    if (typeof address === 'string') out.location ??= clean(address, 300);
    else if (address && typeof address === 'object') {
      const a = address as Json;
      const city = clean(a.addressLocality, 100);
      const country = typeof a.addressCountry === 'string' ? clean(a.addressCountry, 100) : clean((a.addressCountry as Json | undefined)?.name, 100);
      out.location ??= city ?? clean(place.name, 300);
      if (country && country.length > 2) out.country ??= country; // "IN" alone is not worth showing
    } else out.location ??= clean(place.name, 300);
  }
  return out;
}

const modeOf = (attendance: unknown, online?: boolean, hasPlace?: boolean): Mode | undefined => {
  const text = String(first(attendance as string | string[]) ?? '');
  if (/Mixed/i.test(text)) return 'hybrid';
  if (/Offline/i.test(text)) return 'offline';
  if (/Online/i.test(text)) return 'online';
  if (online && hasPlace) return 'hybrid';
  if (online) return 'online';
  return undefined;
};

/** A kind is only suggested when the title says it outright. */
export function guessType(title: string): EventType | undefined {
  const rules: [RegExp, EventType][] = [
    [/\bdesignathon\b/i, 'designathon'],
    [/\bhack(athon|fest|day)\b/i, 'hackathon'],
    [/\bworkshop\b/i, 'workshop'],
    [/\b(conference|summit|conf)\b/i, 'conference'],
    [/\bexpo\b/i, 'expo'],
    [/\bmeet-?up\b/i, 'meetup'],
    [/\b(competition|contest|challenge|awards?)\b/i, 'competition'],
  ];
  return rules.find(([pattern]) => pattern.test(title))?.[1];
}

/** Reads what a page publishes about itself (JSON-LD, then Open Graph, then <title>), then the dates and cost its words state. */
export function readPageInfo(html: string, pageUrl: string, now = new Date()): PageInfo {
  const meta = metaTags(html);
  const event = jsonLdNodes(html).find(isEvent);
  const info: PageInfo = {};

  const tagTitle = clean(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1], 300);
  info.title = clean(event?.name, 300) ?? clean(meta.get('og:title'), 300) ?? tagTitle;
  info.description = summary(event?.description) ?? summary(meta.get('og:description')) ?? summary(meta.get('description'));
  info.imageUrl = absolute(first(event?.image as unknown), pageUrl) ?? absolute(meta.get('og:image'), pageUrl);

  if (event) {
    const organizer = first(event.organizer as Json | Json[] | string | undefined);
    // An organisation, not a person: nobody's name is collected.
    info.organizer = typeof organizer === 'string' ? clean(organizer, 200) : /Person$/.test(String(organizer?.['@type'])) ? undefined : clean(organizer?.name, 200);
    info.eventStart = dateOf(event.startDate);
    info.eventEnd = dateOf(event.endDate);
    const place = placeOf(event.location);
    info.location = place.location;
    info.country = place.country;
    info.mode = modeOf(event.eventAttendanceMode, place.online, !!place.location);
  }
  const text = readText(linesOf(html, decode), now, info.eventStart, info.eventEnd);
  if (text.periodIsRegistration) info.eventStart = info.eventEnd = undefined;
  const tickets = event ? ticketsOf(event) : {};
  const sources: NonNullable<PageInfo['sources']> = {};
  const from = (found: Found) => noteFor('From the page', found);
  if (text.eventStart) {
    info.eventStart = text.eventStart.value;
    info.eventEnd = text.eventEnd;
    sources.eventStart = from(text.eventStart);
  }
  if (text.registrationClose) {
    info.registrationClose = text.registrationClose.value;
    sources.registrationClose = from(text.registrationClose);
  } else if (tickets.closes && !(info.eventStart && tickets.closes.slice(0, 10) > info.eventStart.slice(0, 10))) {
    info.registrationClose = tickets.closes;
    sources.registrationClose = 'From the page’s ticket details.';
  }
  if (text.submissionDeadline) {
    info.submissionDeadline = text.submissionDeadline.value;
    sources.submissionDeadline = from(text.submissionDeadline);
  }
  if (tickets.feeAmount && text.fee?.type === 'paid' && text.fee.amount !== tickets.feeAmount) info.feeType = 'paid'; // the page gives other prices too
  else if (tickets.feeType) Object.assign(info, { feeType: tickets.feeType, feeAmount: tickets.feeAmount, currency: tickets.currency });
  else if (text.fee) Object.assign(info, { feeType: text.fee.type, feeAmount: text.fee.amount, currency: text.fee.currency });
  if (Object.keys(sources).length) info.sources = sources;
  if (info.title) info.type = guessType(info.title);
  return Object.fromEntries(Object.entries(info).filter(([, v]) => v !== undefined)) as PageInfo;
}
