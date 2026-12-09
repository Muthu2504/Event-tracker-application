// @vitest-environment jsdom
import './setup';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { RemindersScreen } from '@/components/RemindersScreen';
import { DEFAULT_SETTINGS } from '@/lib/domain/reminders';
import type { Deadline } from '@/lib/server/reminders';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

// Friday 12 March 2027, 10:00 in India.
const NOW = '2027-03-12T04:30:00.000Z';
const make = (id: string, deadlineAt: string, over: Partial<Deadline> = {}): Deadline => ({
  eventId: `e-${id}`, title: `Event ${id}`, kind: 'registration', deadlineAt, on: true, ...over,
});
const LIST = [
  make('a', '2027-03-12T18:29:00.000Z'),
  make('b', '2027-03-13T18:29:00.000Z', { kind: 'submission' }),
  make('c', '2027-03-15T18:29:00.000Z', { kind: 'event_start' }),
  make('d', '2027-03-30T18:29:00.000Z', { on: false }),
];

type Enable = (eventId: string, kind: string, on: boolean) => Promise<{ ok: boolean; message?: string }>;
type Timing = Parameters<typeof RemindersScreen>[0]['saveTiming'];
let setEnabled: Mock<Enable>;
let saveTiming: Mock<Timing>;

function show(deadlines = LIST, offsets = DEFAULT_SETTINGS.offsets) {
  render(<RemindersScreen deadlines={deadlines} now={NOW} userTz="Asia/Kolkata" sendTime="09:00"
    offsets={offsets} setEnabled={setEnabled} saveTiming={saveTiming} />);
}
const row = (title: string) => screen.getByRole('link', { name: new RegExp(title) }).closest('li') as HTMLElement;

beforeEach(() => {
  refresh.mockClear();
  setEnabled = vi.fn<Enable>(async () => ({ ok: true }));
  saveTiming = vi.fn<Timing>(async () => ({ ok: true }));
});

describe('what is coming', () => {
  it('says what the page is for, and keeps the settings out of the way', () => {
    show();
    expect(screen.getByText('Upcoming dates. The bell shows whether Pinned will email you about each.')).toBeTruthy();
    expect(screen.queryByText(/Emails go out/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Email settings' })).toBeTruthy();
  });

  it('shows each date with when it falls and how long is left', () => {
    show();
    expect(within(row('Event a')).getByText('Mar 12')).toBeTruthy();
    expect(within(row('Event a')).getByText('Registration closes · Today')).toBeTruthy();
    expect(within(row('Event b')).getByText('Submission due · Tomorrow')).toBeTruthy();
    expect(within(row('Event c')).getByText('Event starts · 3 days left')).toBeTruthy();
  });

  it('opens the event from anywhere on the row', () => {
    show();
    const link = screen.getByRole('link', { name: /Event a/ });
    expect(link.getAttribute('href')).toBe('/?event=e-a');
    expect(link.classList.contains('rem-link')).toBe(true);
    expect(within(row('Event a')).getAllByRole('link')).toHaveLength(1);
  });

  it('shows the next six, then the rest on request', () => {
    const many = Array.from({ length: 8 }, (_, i) => make(`m${i}`, `2027-04-${String(10 + i)}T10:00:00.000Z`));
    show(many);
    expect(screen.getAllByRole('link', { name: /Event m/ })).toHaveLength(6);
    fireEvent.click(screen.getByRole('button', { name: 'Show all 8' }));
    expect(screen.getAllByRole('link', { name: /Event m/ })).toHaveLength(8);
    expect(screen.queryByRole('button', { name: /^Show all/ })).toBeNull();
  });

  it('says so when there is nothing to show', () => {
    show([]);
    expect(screen.getByRole('heading', { name: 'No reminders coming up' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Add an event' }).getAttribute('href')).toBe('/?add=1');
  });
});

describe('emails for one date', () => {
  const bell = (title: string) => within(row(title)).getByRole('button', { name: /Email reminders for/ });

  it('shows whether they are on, in words', () => {
    show();
    expect(bell('Event a').getAttribute('aria-pressed')).toBe('true');
    expect(within(row('Event a')).getByText('Email on')).toBeTruthy();
    expect(bell('Event d').getAttribute('aria-pressed')).toBe('false');
    expect(within(row('Event d')).getByText('Email off')).toBeTruthy();
  });

  it('turns them off at once, and back on', async () => {
    show();
    await act(async () => { fireEvent.click(bell('Event a')); });
    expect(setEnabled).toHaveBeenCalledWith('e-a', 'registration', false);
    expect(within(row('Event a')).getByText('Email off')).toBeTruthy();
    await act(async () => { fireEvent.click(bell('Event a')); });
    expect(setEnabled).toHaveBeenLastCalledWith('e-a', 'registration', true);
    expect(within(row('Event a')).getByText('Email on')).toBeTruthy();
  });

  it('puts it back and explains when it could not be saved', async () => {
    setEnabled.mockResolvedValue({ ok: false, message: 'That event no longer exists.' });
    show();
    await act(async () => { fireEvent.click(bell('Event a')); });
    expect(within(row('Event a')).getByText('Email on')).toBeTruthy();
    expect(screen.getByText('That event no longer exists.').closest('.toast-area')).toBeTruthy();
  });
});

describe('when to remind me', () => {
  beforeEach(() => {});
  const group = (name: string) => within(screen.getByRole('group', { name }));
  const save = () => screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement;

  const open = () => fireEvent.click(screen.getByRole('button', { name: 'Email settings' }));

  it('opens from Email settings', () => {
    show();
    expect(screen.queryByRole('dialog')).toBeNull();
    open();
    expect(screen.getByRole('heading', { name: 'When to remind me' })).toBeTruthy();
  });

  it('explains what to do, and shows in words what the choices add up to', () => {
    show();
    open();
    expect(screen.getByText('Pinned emails you before each deadline. Choose how early.')).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Before registration closes' })).toBeTruthy();
    expect(screen.getByTestId('rem-preview').textContent)
      .toBe("You'll get an email at 9:00 AM, 3 days and 1 day before registration closes; 2 days before a submission is due; and 1 day before an event starts.");
    fireEvent.click(within(screen.getByRole('group', { name: 'Before registration closes' })).getByRole('checkbox', { name: '1 week' }));
    expect(screen.getByTestId('rem-preview').textContent).toContain('1 week, 3 days and 1 day before registration closes');
  });

  it('shows the current days as taps, and saves only when something changed', async () => {
    show();
    open();
    expect((group('Before registration closes').getByRole('checkbox', { name: '3 days' }) as HTMLInputElement).checked).toBe(true);
    expect((group('Before registration closes').getByRole('checkbox', { name: '1 week' }) as HTMLInputElement).checked).toBe(false);
    expect(save().disabled).toBe(true);
    fireEvent.click(group('Before registration closes').getByRole('checkbox', { name: '1 week' }));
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
    open();
    fireEvent.change(screen.getByLabelText('Send at'), { target: { value: '6 pm' } });
    await act(async () => { fireEvent.click(save()); });
    expect(saveTiming).toHaveBeenCalledWith(expect.objectContaining({ sendTime: '18:00' }));
  });

  it('refuses a time it cannot read', () => {
    show();
    open();
    fireEvent.change(screen.getByLabelText('Send at'), { target: { value: 'soonish' } });
    expect(save().disabled).toBe(true);
  });

  it('stops at five reminders for one date', () => {
    render(<RemindersScreen deadlines={[]} now={NOW} userTz="Asia/Kolkata" sendTime="09:00"
      offsets={{ ...DEFAULT_SETTINGS.offsets, registration: [14, 7, 3, 2, 1] }} setEnabled={setEnabled} saveTiming={saveTiming} />);
    open();
    expect((group('Before registration closes').getByRole('checkbox', { name: 'Same day' }) as HTMLInputElement).disabled).toBe(true);
    expect((group('Before registration closes').getByRole('checkbox', { name: '3 days' }) as HTMLInputElement).disabled).toBe(false);
  });

  it('keeps a day you set earlier that is not one of the usual', () => {
    render(<RemindersScreen deadlines={[]} now={NOW} userTz="Asia/Kolkata" sendTime="09:00"
      offsets={{ ...DEFAULT_SETTINGS.offsets, registration: [5, 1] }} setEnabled={setEnabled} saveTiming={saveTiming} />);
    open();
    expect((group('Before registration closes').getByRole('checkbox', { name: '5 days' }) as HTMLInputElement).checked).toBe(true);
  });
});
