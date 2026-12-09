import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '@/lib/domain/reminders';
import { buildReminderEmail } from '@/lib/server/email';
import { IST, makeEvent } from '../fixtures';

const now = new Date('2027-03-12T03:30:00Z');
const links = { registered: 'https://app/a/1', snooze: 'https://app/a/2', settings: 'https://app/reminders' };
const event = makeEvent({
  title: 'Design <Jam> & "Friends"', sourceUrl: 'https://a.com/e?x=1&y=2', timezone: IST,
  registrationClose: '2027-03-14T18:00', feeType: 'free', mode: 'online',
});
const reminder = { kind: 'registration' as const, deadlineAt: new Date('2027-03-14T12:30:00Z') };
const build = (e = event, r: { kind: 'registration' | 'submission' | 'event_start'; deadlineAt: Date } = reminder) =>
  buildReminderEmail(e, r, DEFAULT_SETTINGS, links, now);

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
    for (const label of ['Register now', 'Mark as registered', 'Snooze 1 day', 'Manage reminders']) {
      expect(html).toContain(label);
    }
    expect(html).not.toContain('Unsubscribe');
  });
  it('drops Register now without a link', () => {
    expect(build(makeEvent({ registrationClose: '2027-03-14' })).html).not.toContain('Register now');
  });
  it('words submission and start reminders differently, without Mark as registered', () => {
    const sub = build(event, { kind: 'submission', deadlineAt: new Date('2027-03-13T12:00:00Z') });
    expect(sub.subject).toMatch(/^Submission closes tomorrow: /);
    const start = build(event, { kind: 'event_start', deadlineAt: new Date('2027-03-13T12:00:00Z') });
    expect(start.subject).toMatch(/^Starts tomorrow: /);
    expect(start.html).not.toContain('Mark as registered');
    expect(start.html).toContain('Official page');
  });
  it('keeps line breaks out of the subject', () => {
    expect(build(makeEvent({ title: 'a\r\nBcc: x@y.com' })).subject).not.toMatch(/[\r\n]/);
  });
});
