import { DateTime } from 'luxon';
import type { ReminderSettings } from '@/lib/domain/reminders';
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
  submission: { subject: 'Submission closes', line: 'Submit by' },
  event_start: { subject: 'Starts', line: 'Starts' },
};

const capitalize = (v: string) => v[0].toUpperCase() + v.slice(1);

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
  if (e.sourceUrl) buttons.push([r.kind === 'registration' ? 'Register now' : 'Official page', e.sourceUrl]);
  if (r.kind === 'registration') buttons.push(['Mark as registered', links.registered]);
  buttons.push(['Snooze 1 day', links.snooze]);

  const button = ([label, href]: [string, string], primary: boolean) =>
    `<a href="${escapeHtml(href)}" style="display:inline-block;margin:0 8px 8px 0;padding:12px 16px;border-radius:8px;` +
    `text-decoration:none;font-weight:600;border:1px solid #1F2A56;` +
    `${primary ? 'background:#1F2A56;color:#FFFFFF' : 'color:#1F2A56'}">${label}</a>`;

  const image = e.imageUrl
    ? `<img src="${escapeHtml(e.imageUrl)}" alt="" width="480" style="max-width:100%;border-radius:12px">`
    : '';

  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#F5F6FA;color:#171C33;font-family:Arial,sans-serif">
<div style="max-width:480px;margin:0 auto;background:#FFFFFF;border:1px solid #E3E6F0;border-radius:12px;padding:24px">
${image}<h1 style="font-size:20px;line-height:28px;overflow-wrap:anywhere">${escapeHtml(title)}</h1>
<p style="font-size:16px"><strong>${escapeHtml(date)}</strong></p>
${facts ? `<p style="color:#555B76">${escapeHtml(facts)}</p>` : ''}
<p>${buttons.map((b, i) => button(b, i === 0)).join('')}</p>
<p style="font-size:12px"><a href="${escapeHtml(links.settings)}" style="color:#555B76">Manage reminders</a></p>
</div></body></html>`;

  const text = [title, date, facts, ...buttons.map(([label, href]) => `${label}: ${href}`), `Manage reminders: ${links.settings}`]
    .filter(Boolean)
    .join('\n');

  return { subject: `${words.subject} ${when}: ${title}`, html, text };
}
