// @vitest-environment jsdom
import './setup';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { RemindersScreen } from '@/components/RemindersScreen';
import { DEFAULT_SETTINGS } from '@/lib/domain/reminders';
import type { Outcome, UpcomingReminder } from '@/lib/server/reminders';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

// Friday 12 March 2027, 10:00 in India.
const NOW = '2027-03-12T04:30:00.000Z';
const make = (id: string, remindAt: string, over: Partial<UpcomingReminder> = {}): UpcomingReminder => ({
  id, eventId: `e-${id}`, title: `Event ${id}`, kind: 'registration', remindAt,
  deadlineAt: '2027-03-15T18:29:00.000Z', on: true, own: false, ...over,
});
const LIST = [
  make('a', '2027-03-12T08:30:00.000Z'),
  make('b', '2027-03-13T03:30:00.000Z'),
  make('c', '2027-03-16T03:30:00.000Z', { kind: 'submission', deadlineAt: '2027-03-19T12:30:00.000Z' }),
  make('d', '2027-03-25T03:30:00.000Z', { kind: 'event_start', deadlineAt: '2027-03-26T03:30:00.000Z' }),
];

const ok: Outcome = { ok: true, message: 'Done.' };
type Timing = Parameters<typeof RemindersScreen>[0]['saveTiming'];
let setOn: Mock<(id: string, on: boolean) => Promise<Outcome>>;
let snooze: Mock<(id: string) => Promise<Outcome>>;
let saveTiming: Mock<Timing>;

function show(reminders = LIST) {
  render(<RemindersScreen reminders={reminders} now={NOW} userTz="Asia/Kolkata" sendTime="09:00"
    offsets={DEFAULT_SETTINGS.offsets} setOn={setOn} snooze={snooze} saveTiming={saveTiming} />);
}
const row = (title: string) => screen.getByRole('link', { name: title }).closest('li') as HTMLElement;

beforeEach(() => {
  refresh.mockClear();
  setOn = vi.fn<(id: string, on: boolean) => Promise<Outcome>>(async () => ok);
  snooze = vi.fn<(id: string) => Promise<Outcome>>(async () => ok);
  saveTiming = vi.fn<Timing>(async () => ({ ok: true }));
});

describe('upcoming reminders', () => {
  it('groups them by when they arrive', () => {
    show();
    const groups = [...document.querySelectorAll('.group-title')].map((g) => g.textContent);
    expect(groups).toEqual(['Today', 'Tomorrow', 'This week', 'Later']);
    expect(within(row('Event a')).getByText('2:00 PM')).toBeTruthy();
    expect(within(row('Event d')).getByText('Thu, Mar 25')).toBeTruthy();
  });

  it('says what each one is about, and links to the event', () => {
    show();
    expect(within(row('Event a')).getByText(/Registration closes in 3 days/)).toBeTruthy();
    expect(within(row('Event c')).getByText(/Submission due in 3 days/)).toBeTruthy();
    expect(within(row('Event d')).getByText(/Event starts tomorrow/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Event a' }).getAttribute('href')).toBe('/?event=e-a');
  });

  it('says so when there is nothing to show', () => {
    show([]);
    expect(screen.getByRole('heading', { name: 'No reminders coming up' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Add an event' }).getAttribute('href')).toBe('/?add=1');
  });
});

describe('snooze, turn off and remove', () => {
  it('snoozes and refreshes the list', async () => {
    show();
    await act(async () => { fireEvent.click(within(row('Event a')).getByRole('button', { name: 'Snooze' })); });
    expect(snooze).toHaveBeenCalledWith('a');
    expect(screen.getByText('Done.').closest('.toast-area')).toBeTruthy();
    expect(refresh).toHaveBeenCalled();
  });

  it('turns one off at once, and back on', async () => {
    show();
    await act(async () => { fireEvent.click(within(row('Event b')).getByRole('button', { name: 'Turn off' })); });
    expect(setOn).toHaveBeenCalledWith('b', false);
    expect(within(row('Event b')).getByText('Off')).toBeTruthy();
    expect(within(row('Event b')).queryByRole('button', { name: 'Snooze' })).toBeNull();
    await act(async () => { fireEvent.click(within(row('Event b')).getByRole('button', { name: 'Turn on' })); });
    expect(setOn).toHaveBeenLastCalledWith('b', true);
    expect(within(row('Event b')).queryByText('Off')).toBeNull();
  });

  it('puts it back and explains when the server says no', async () => {
    setOn.mockResolvedValue({ ok: false, message: 'That reminder is no longer there.' });
    show();
    await act(async () => { fireEvent.click(within(row('Event b')).getByRole('button', { name: 'Turn off' })); });
    expect(within(row('Event b')).queryByText('Off')).toBeNull();
    expect(screen.getByText('That reminder is no longer there.').closest('.toast-area')).toBeTruthy();
  });

  it('removes your own instead of switching it off', async () => {
    show([make('x', '2027-03-13T03:30:00.000Z', { own: true })]);
    expect(screen.getByText('Added by you')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Turn off' })).toBeNull();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Remove' })); });
    expect(setOn).toHaveBeenCalledWith('x', false);
    expect(screen.queryByRole('link', { name: 'Event x' })).toBeNull();
  });
});

describe('when to remind me', () => {
  const group = (name: string) => within(screen.getByRole('group', { name }));
  const save = () => screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement;

  it('shows the current days as taps, and saves only when something changed', async () => {
    show();
    expect((group('Registration closes').getByRole('checkbox', { name: '3 days' }) as HTMLInputElement).checked).toBe(true);
    expect((group('Registration closes').getByRole('checkbox', { name: '1 week' }) as HTMLInputElement).checked).toBe(false);
    expect(save().disabled).toBe(true);
    fireEvent.click(group('Registration closes').getByRole('checkbox', { name: '1 week' }));
    expect(save().disabled).toBe(false);
    await act(async () => { fireEvent.click(save()); });
    expect(saveTiming).toHaveBeenCalledWith({
      sendTime: '09:00', offsets: { registration: [7, 3, 1], submission: [2], event_start: [1] },
    });
    expect(screen.getByText(/^Saved/).closest('.toast-area')).toBeTruthy();
    expect(refresh).toHaveBeenCalled();
  });

  it('changes the time of day', async () => {
    show();
    fireEvent.change(screen.getByLabelText('Send at'), { target: { value: '6 pm' } });
    await act(async () => { fireEvent.click(save()); });
    expect(saveTiming).toHaveBeenCalledWith(expect.objectContaining({ sendTime: '18:00' }));
  });

  it('refuses a time it cannot read', () => {
    show();
    fireEvent.change(screen.getByLabelText('Send at'), { target: { value: 'soonish' } });
    expect(save().disabled).toBe(true);
  });

  it('stops at five reminders for one date', () => {
    render(<RemindersScreen reminders={[]} now={NOW} userTz="Asia/Kolkata" sendTime="09:00"
      offsets={{ ...DEFAULT_SETTINGS.offsets, registration: [14, 7, 3, 2, 1] }} setOn={setOn} snooze={snooze} saveTiming={saveTiming} />);
    expect((group('Registration closes').getByRole('checkbox', { name: 'Same day' }) as HTMLInputElement).disabled).toBe(true);
    expect((group('Registration closes').getByRole('checkbox', { name: '3 days' }) as HTMLInputElement).disabled).toBe(false);
  });

  it('keeps a day you set earlier that is not one of the usual', () => {
    render(<RemindersScreen reminders={[]} now={NOW} userTz="Asia/Kolkata" sendTime="09:00"
      offsets={{ ...DEFAULT_SETTINGS.offsets, registration: [5, 1] }} setOn={setOn} snooze={snooze} saveTiming={saveTiming} />);
    expect((group('Registration closes').getByRole('checkbox', { name: '5 days' }) as HTMLInputElement).checked).toBe(true);
  });
});
