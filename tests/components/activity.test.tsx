// @vitest-environment jsdom
import './setup';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import EventNotFound from '@/app/(app)/events/[id]/not-found';
import { ActivityScreen } from '@/components/ActivityScreen';
import type { UpcomingReminder } from '@/lib/server/reminders';
import { IST } from '../fixtures';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

type Props = Parameters<typeof ActivityScreen>[0];
const NOW = '2027-03-10T06:00:00.000Z';
const make = (id: string, remindAt: string, over: Partial<UpcomingReminder> = {}) => ({
  id, eventId: `e-${id}`, title: `Event ${id}`, kind: 'registration', remindAt, deadlineAt: '2027-03-20T18:29:00.000Z', on: true, own: false, ...over,
}) as UpcomingReminder;
const show = (over: Partial<Props> = {}) => {
  const setReminderOn = vi.fn(async () => ({ ok: true, message: '' }));
  render(<ActivityScreen coming={[make('a', '2027-03-11T03:30:00.000Z'), make('b', '2027-03-13T03:30:00.000Z')]} past={[]} now={NOW} userTz={IST}
    emailsOn practice={false} setReminderOn={setReminderOn} {...over} />);
  return setReminderOn;
};
const flip = (i: number) => act(async () => { fireEvent.click(screen.getAllByRole('switch')[i]); });

describe('activity', () => {
  it('groups what is coming by day, each leading to its event', () => {
    show();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Tomorrow', 'Sat 13 Mar']);
    const day = within(screen.getByRole('region', { name: 'Tomorrow' }));
    expect(day.getByText('9 AM')).toBeTruthy();
    expect(day.getByRole('link').getAttribute('href')).toBe('/events/e-a');
    expect(day.getByText('Registration closes Sat 20 Mar')).toBeTruthy();
  });

  it('keeps one you switched off in its place, so it can come back', async () => {
    const save = show();
    await flip(0);
    expect(save).toHaveBeenCalledWith('a', false);
    expect(screen.getAllByRole('switch').map((s) => s.getAttribute('aria-checked'))).toEqual(['false', 'true']);
  });

  it('puts it back and says so under that row when it was not saved', async () => {
    show({ setReminderOn: async () => { throw new Error('offline'); } });
    await flip(1);
    expect(screen.getAllByRole('switch')[1].getAttribute('aria-checked')).toBe('true');
    const alert = screen.getByRole('alert');
    expect(alert.previousElementSibling?.textContent).toContain('Event b');
    expect(within(alert).getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('lists what was sent and what was not', () => {
    show({ past: [
      { id: '1', eventId: 'x', title: 'Jam', kind: 'registration', at: '2027-03-09T03:30:00.000Z', deadlineAt: NOW, sent: true },
      { id: '2', eventId: 'y', title: 'Expo', kind: 'submission', at: '2027-03-05T03:30:00.000Z', deadlineAt: NOW, sent: false },
    ] });
    fireEvent.click(screen.getByRole('button', { name: 'Past' }));
    expect(screen.getByRole('region', { name: 'Yesterday' }).textContent).toContain('Sent');
    expect(screen.getByRole('region', { name: 'Fri 5 Mar' }).textContent).toContain('Not sent in time');
  });

  it('is honest when emails are off, being retried, or not planned', () => {
    show({ emailsOn: false, coming: [make('a', '2027-03-11T03:30:00.000Z', { retrying: true })] });
    expect(screen.getByRole('link', { name: 'Turn them on in Settings' }).getAttribute('href')).toBe('/settings');
    expect((screen.getByRole('switch') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Trying again/)).toBeTruthy();
  });

  it('leads somewhere when there is nothing', () => {
    show({ coming: [] });
    fireEvent.click(screen.getByRole('button', { name: 'Add event' }));
    expect(push).toHaveBeenCalledWith('/?add=1');
    fireEvent.click(screen.getByRole('button', { name: 'Past' }));
    expect(screen.getByRole('heading', { name: 'No emails sent yet' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /coming up/ })?.textContent).not.toBe('See what’s coming up');
  });

  it('leads from an empty Past to what is coming, keeping the keyboard in place', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Past' }));
    fireEvent.click(screen.getByRole('button', { name: 'See what’s coming up' }));
    expect(screen.getAllByRole('switch')).toHaveLength(2);
    expect(document.activeElement?.textContent).toBe('Coming up');
  });
});

describe('an event that is not there', () => {
  it('leads back to all events', () => {
    render(<EventNotFound />);
    expect(screen.getByRole('link', { name: 'See all events' }).getAttribute('href')).toBe('/events');
  });
});
