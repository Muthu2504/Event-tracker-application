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
  eventId: `e-${id}`, title: `Event ${id}`, kind: 'registration', deadlineAt, ...over,
});
const LIST = [
  make('a', '2027-03-12T18:29:00.000Z'),
  make('b', '2027-03-13T18:29:00.000Z', { kind: 'submission' }),
  make('c', '2027-03-15T18:29:00.000Z', { kind: 'event_start' }),
  make('d', '2027-03-30T18:29:00.000Z'),
];

type Enable = (eventId: string, kind: string, on: boolean) => Promise<{ ok: boolean; message?: string }>;
type Timing = Parameters<typeof RemindersScreen>[0]['saveTiming'];
let setEnabled: Mock<Enable>;
let saveTiming: Mock<Timing>;

function show(deadlines = LIST, offsets = DEFAULT_SETTINGS.offsets) {
  render(<RemindersScreen deadlines={deadlines} now={NOW} userTz="Asia/Kolkata" sendTime="09:00"
    offsets={offsets} setEnabled={setEnabled} saveTiming={saveTiming} />);
}
const row = (title: string) => screen.getByText(title).closest('li') as HTMLElement;

beforeEach(() => {
  refresh.mockClear();
  setEnabled = vi.fn<Enable>(async () => ({ ok: true }));
  saveTiming = vi.fn<Timing>(async () => ({ ok: true }));
});

describe('what is coming', () => {
  it('says what the page is for, and keeps the settings out of the way', () => {
    show();
    expect(screen.getByText('Pinned emails you before these dates. Remove one to stop its emails.')).toBeTruthy();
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

  it('opens the event with its own button, not by clicking the row', () => {
    show();
    expect(within(row('Event a')).getByRole('link', { name: 'Open Event a' }).getAttribute('href')).toBe('/?event=e-a');
    expect(within(row('Event a')).getAllByRole('link')).toHaveLength(1);
    expect(row('Event a').querySelector('.rem-link')).toBeNull();
  });

  it('shows the next six, then the rest on request', () => {
    const many = Array.from({ length: 8 }, (_, i) => make(`m${i}`, `2027-04-${String(10 + i)}T10:00:00.000Z`));
    show(many);
    expect(screen.getAllByRole('link', { name: /^Open Event m/ })).toHaveLength(6);
    fireEvent.click(screen.getByRole('button', { name: 'Show all 8' }));
    expect(screen.getAllByRole('link', { name: /^Open Event m/ })).toHaveLength(8);
    expect(screen.queryByRole('button', { name: /^Show all/ })).toBeNull();
  });

  it('says so when there is nothing to show', () => {
    show([]);
    expect(screen.getByRole('heading', { name: 'No reminders coming up' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Add an event' }).getAttribute('href')).toBe('/?add=1');
  });
});

describe('removing a reminder', () => {
  const remove = (title: string) => within(row(title)).getByRole('button', { name: /^Remove reminders for/ });

  it('takes the row off the page at once and offers to undo', async () => {
    show();
    await act(async () => { fireEvent.click(remove('Event b')); });
    expect(setEnabled).toHaveBeenCalledWith('e-b', 'submission', false);
    expect(screen.queryByText('Event b')).toBeNull();
    expect(screen.getByText('Reminders removed for Event b.').closest('.toast-area')).toBeTruthy();
  });

  it('puts it back in its place when you undo', async () => {
    show();
    await act(async () => { fireEvent.click(remove('Event b')); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Undo' })); });
    expect(setEnabled).toHaveBeenLastCalledWith('e-b', 'submission', true);
    const order = screen.getAllByRole('link', { name: /^Open Event/ }).map((l) => l.getAttribute('aria-label'));
    expect(order).toEqual(['Open Event a', 'Open Event b', 'Open Event c', 'Open Event d']);
  });

  it('puts it back and explains when it could not be removed', async () => {
    setEnabled.mockResolvedValue({ ok: false, message: 'That event no longer exists.' });
    show();
    await act(async () => { fireEvent.click(remove('Event a')); });
    expect(screen.getByText('Event a')).toBeTruthy();
    expect(screen.getByText('That event no longer exists.').closest('.toast-area')).toBeTruthy();
  });

  it('shows the empty page when the last one is removed', async () => {
    show([make('only', '2027-03-20T10:00:00.000Z')]);
    await act(async () => { fireEvent.click(remove('Event only')); });
    expect(screen.getByRole('heading', { name: 'No reminders coming up' })).toBeTruthy();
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
    expect(screen.getByRole('heading', { name: 'Email reminders' })).toBeTruthy();
  });

  it('says in one line what it is for, and names each group by what it counts back from', () => {
    show();
    open();
    expect(screen.getByText('Choose how early Pinned emails you before each deadline.')).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Before registration closes' })).toBeTruthy();
    expect(screen.queryByTestId('rem-preview')).toBeNull();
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

  it('picks the time of day from a menu, not by typing', async () => {
    show();
    open();
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Send at: 9:00 AM' }));
    const menu = within(screen.getByRole('menu', { name: 'Send at' }));
    expect(menu.getByRole('menuitemradio', { name: '9:00 AM' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(menu.getByRole('menuitemradio', { name: '6:00 PM' }));
    expect(screen.queryByRole('menu')).toBeNull();
    await act(async () => { fireEvent.click(save()); });
    expect(saveTiming).toHaveBeenCalledWith(expect.objectContaining({ sendTime: '18:00' }));
  });

  it('keeps a time you set earlier that is not on the half hour', () => {
    render(<RemindersScreen deadlines={[]} now={NOW} userTz="Asia/Kolkata" sendTime="08:15"
      offsets={DEFAULT_SETTINGS.offsets} setEnabled={setEnabled} saveTiming={saveTiming} />);
    open();
    expect(screen.getByRole('button', { name: 'Send at: 8:15 AM' })).toBeTruthy();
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
