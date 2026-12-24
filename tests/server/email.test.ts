import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '@/lib/domain/reminders';
import { buildReminderEmail, buildTestEmail } from '@/lib/server/email';
import { IST, makeEvent } from '../fixtures';

const now = new Date('2027-03-12T03:30:00Z');
const links = { registered: 'https://app/a/1', snooze: 'https://app/a/2', settings: 'https://app/settings' };
const event = makeEvent({
  title: 'Design <Jam> & "Friends"', sourceUrl: 'https://a.com/e?x=1&y=2', timezone: IST,
  registrationClose: '2027-03-14T18:00', feeType: 'free', mode: 'online',
});
const reminder = { kind: 'registration' as const, deadlineAt: new Date('2027-03-14T12:30:00Z') };
const build = (e = event, r: { kind: 'registration' | 'submission' | 'event_start'; deadlineAt: Date } = reminder) =>
  buildReminderEmail(e, r, DEFAULT_SETTINGS, links, now);

it('the test email says what it is and links to Settings', () => {
  const mail = buildTestEmail('https://app/settings');
  expect(mail.html).toContain('href="https://app/settings"');
  expect(mail.text).toContain('It works');
});

describe('buildReminderEmail', () => {
  it('puts the countdown and title in the subject', () => {
    expect(build().subject).toBe('Registration closes in 2 days: Design <Jam> & "Friends"');
  });
  it('shows the deadline in the user timezone', () => {
    expect(build().text).toContain('Closes Sun, 14 Mar, 6:00 PM IST (2 days left)');
    expect(build().text).toContain('Free · Online');
  });
  it('treats the title as text, never markup', () => {
    const { html } = build();
    expect(html).toContain('Design &lt;Jam&gt; &amp; &quot;Friends&quot;');
    expect(html).not.toContain('<Jam>');
    expect(html).toContain('href="https://a.com/e?x=1&amp;y=2"');
  });
  it('offers the buttons', () => {
    const { html } = build();
    for (const label of ['Open registration', 'I’ve registered', 'Remind me tomorrow', 'Change when emails arrive']) {
      expect(html).toContain(label);
    }
    expect(html).not.toContain('Unsubscribe');
  });
  it('drops Open registration without a link', () => {
    expect(build(makeEvent({ registrationClose: '2027-03-14' })).html).not.toContain('Open registration');
  });
  it('words submission and start reminders differently, without I’ve registered', () => {
    const sub = build(event, { kind: 'submission', deadlineAt: new Date('2027-03-13T12:00:00Z') });
    expect(sub.subject).toMatch(/^Submission due tomorrow: /);
    const start = build(event, { kind: 'event_start', deadlineAt: new Date('2027-03-13T12:00:00Z') });
    expect(start.subject).toMatch(/^Starts tomorrow: /);
    expect(start.html).not.toContain('I’ve registered');
    expect(start.html).toContain('Open event page');
  });
  it('offers I’ve registered on a start reminder when no deadline is known', () => {
    const start = { kind: 'event_start' as const, deadlineAt: new Date('2027-03-13T12:00:00Z') };
    expect(build(makeEvent({ eventStart: '2027-03-13T17:30' }), start).html).toContain('I’ve registered');
    expect(build(makeEvent({ eventStart: '2027-03-13T17:30', status: 'registered' }), start).html).not.toContain('I’ve registered');
  });
  it('keeps line breaks out of the subject', () => {
    expect(build(makeEvent({ title: 'a\r\nBcc: x@y.com' })).subject).not.toMatch(/[\r\n]/);
  });
});
