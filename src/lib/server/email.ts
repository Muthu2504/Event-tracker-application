import { DateTime } from 'luxon';
import { startIsAllWeKnow, type ReminderSettings } from '@/lib/domain/reminders';
import type { EventRecord, ReminderKind } from '@/lib/domain/types';

export interface Mail {
  subject: string;
  html: string;
  text: string;
}
export interface MailLinks {
  registered: string;
  snooze: string;
  settings: string;
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const WORDS: Record<ReminderKind, { subject: string; line: string }> = {
  registration: { subject: 'Registration closes', line: 'Closes' },
  submission: { subject: 'Submission due', line: 'Submit by' },
  event_start: { subject: 'Starts', line: 'Starts' },
};

const capitalize = (v: string) => v[0].toUpperCase() + v.slice(1);

/** Email programs know neither tokens nor our fonts, so the design system's light colours are written out here. */
const INK = '#12233D', MUTE = '#4A5D77', NAVY = '#17233F', GROUND = '#EDF3F9', SHEET = '#FBFCFE', LINE = '#71849C';
const FONT = "'Funnel Sans',Arial,Helvetica,sans-serif";
const TONE = (days: number) => (days <= 3 ? '#FF9579' : days <= 10 ? '#FFCB6B' : '#A8D1F0');

/** The frame every email shares: a coloured head with the title, then the rest on a plain sheet. */
const frame = (tone: string, title: string, lead: string, body: string, settings: string) =>
  `<!doctype html><html><body style="margin:0;padding:24px 12px;background:${GROUND};color:${INK};font-family:${FONT}">
<div style="max-width:480px;margin:0 auto;background:${SHEET};border-radius:24px;overflow:hidden">
<div style="background:${tone};color:${INK};padding:28px 24px">
<p style="margin:0 0 8px;font-size:15px">${lead}</p>
<h1 style="margin:0;font-size:28px;line-height:32px;letter-spacing:-0.02em;font-weight:600;overflow-wrap:anywhere">${title}</h1></div>
<div style="padding:24px">
${body}
<p style="margin:16px 0 0;font-size:14px;color:${MUTE}"><a href="${settings}" style="color:${MUTE}">Change when emails arrive</a></p>
</div></div></body></html>`;

/** Proves that reminders arrive. Sent only when asked for in Settings. */
export function buildTestEmail(settingsUrl: string): Mail {
  const line = 'Your reminder emails will look like this one, and arrive at this address.';
  return {
    subject: 'Pinned can reach you',
    html: frame('#9FDBBF', 'It works', 'Test email', `<p style="margin:0;font-size:16px;line-height:24px">${line}</p>`, escapeHtml(settingsUrl)),
    text: `It works. ${line}\nChange when emails arrive: ${settingsUrl}`,
  };
}

export function buildReminderEmail(
  e: EventRecord,
  r: { kind: ReminderKind; deadlineAt: Date },
  s: ReminderSettings,
  links: MailLinks,
  now: Date,
): Mail {
  const at = DateTime.fromJSDate(r.deadlineAt, { zone: s.timezone }).setLocale('en-US');
  const today = DateTime.fromJSDate(now, { zone: s.timezone }).startOf('day');
  const days = Math.round(at.startOf('day').diff(today, 'days').days);
  const when = days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
  const left = days <= 0 ? 'today' : `${days} ${days === 1 ? 'day' : 'days'} left`;

  const title = e.title.replace(/[\r\n]+/g, ' ');
  const words = WORDS[r.kind];
  // en-IN names Indian zones "IST" where en-US prints "GMT+5:30".
  const zoneName = at.setLocale(s.timezone === 'Asia/Kolkata' ? 'en-IN' : 'en-US').toFormat('ZZZZ');
  const date = `${words.line} ${at.toFormat('ccc, d LLL, h:mm a')} ${zoneName} (${left})`;
  const fee =
    e.feeType === 'free' ? 'Free' : e.feeType === 'paid' ? [e.currency, e.feeAmount].filter(Boolean).join(' ') || 'Paid' : '';
  const facts = [fee, e.mode ? capitalize(e.mode) : ''].filter(Boolean).join(' · ');

  const buttons: [string, string][] = [];
  if (e.sourceUrl) buttons.push([r.kind === 'registration' ? 'Open registration' : r.kind === 'submission' ? 'Open submission' : 'Open event page', e.sourceUrl]);
  if (r.kind === 'registration' || (r.kind === 'event_start' && startIsAllWeKnow(e))) buttons.push(['I’ve registered', links.registered]);
  buttons.push(['Remind me tomorrow', links.snooze]);

  const button = ([label, href]: [string, string], primary: boolean) =>
    `<a href="${escapeHtml(href)}" style="display:inline-block;margin:0 8px 10px 0;padding:12px 22px;border-radius:12px;` +
    `text-decoration:none;font-weight:600;font-size:16px;border:1px solid ${primary ? NAVY : LINE};` +
    `${primary ? `background:${NAVY};color:#FFFFFF` : `color:${INK}`}">${label}</a>`;

  const image = e.imageUrl
    ? `<img src="${escapeHtml(e.imageUrl)}" alt="" width="432" style="display:block;max-width:100%;border-radius:12px;margin-bottom:16px">`
    : '';

  const html = frame(TONE(days), escapeHtml(title), `${words.subject} ${when}`, `${image}<p style="margin:0 0 4px;font-size:18px;line-height:26px"><strong>${escapeHtml(date)}</strong></p>
${facts ? `<p style="margin:0;font-size:15px;color:${MUTE}">${escapeHtml(facts)}</p>` : ''}
<p style="margin:20px 0 0">${buttons.map((b, i) => button(b, i === 0)).join('')}</p>`, escapeHtml(links.settings));

  const text = [title, date, facts, ...buttons.map(([label, href]) => `${label}: ${href}`), `Change when emails arrive: ${links.settings}`]
    .filter(Boolean)
    .join('\n');

  return { subject: `${words.subject} ${when}: ${title}`, html, text };
}
