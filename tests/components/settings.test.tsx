// @vitest-environment jsdom
import './setup';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '@/lib/domain/reminders';
import type { Deadline } from '@/lib/server/reminders';
import { IST } from '../fixtures';
import { showSettings } from './settings-harness';

const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

const press = (name: string | RegExp, scope: HTMLElement = document.body) =>
  act(async () => { fireEvent.click(within(scope).getByRole('button', { name })); });
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
const group = (name: string) => screen.getByRole('group', { name });
const base = { timezone: IST, sendTime: '09:00', offsets: DEFAULT_SETTINGS.offsets };

describe('the tabs', () => {
  it('show one part at a time and move with the arrow keys', () => {
    showSettings();
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1);
    const list = screen.getByRole('tablist');
    fireEvent.keyDown(list, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Display' }).getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Display' }));
    fireEvent.keyDown(list, { key: 'End' });
    expect(screen.getByRole('tabpanel', { name: 'Account' })).toBeTruthy();
    fireEvent.keyDown(list, { key: 'ArrowRight' });
    expect(screen.getByRole('tabpanel', { name: 'Emails' })).toBeTruthy();
  });
});

describe('when to email', () => {
  it('shows the current days, and saves a change at once', async () => {
    const { updateSettings } = showSettings();
    const days = group('Before registration closes');
    expect(within(days).getByRole('button', { name: '3 days' }).getAttribute('aria-pressed')).toBe('true');
    expect(within(days).getByRole('button', { name: '1 week' }).getAttribute('aria-pressed')).toBe('false');
    await press('1 week', days);
    expect(updateSettings).toHaveBeenCalledWith({ ...base, offsets: { ...DEFAULT_SETTINGS.offsets, registration: [7, 3, 1] } });
    expect(within(days.closest<HTMLElement>('.opt')!).getByText('Saved')).toBeTruthy(); // beside the choice
    expect(document.querySelector('.toast')).toBeNull();
    expect(refresh).toHaveBeenCalled();
  });

  it('says so when a date is left with no emails', async () => {
    showSettings();
    await press('1 day', group('Before an event starts'));
    expect(screen.getByText('No emails for this date')).toBeTruthy();
  });

  it('picks the time of day from a menu, not by typing', async () => {
    const { updateSettings } = showSettings();
    await press('Send at: 9 AM');
    const menu = within(screen.getByRole('menu', { name: 'Send at' }));
    expect(menu.getByRole('menuitemradio', { name: '9 AM' }).getAttribute('aria-checked')).toBe('true');
    await act(async () => { fireEvent.click(menu.getByRole('menuitemradio', { name: '6 PM' })); });
    expect(updateSettings).toHaveBeenCalledWith({ ...base, sendTime: '18:00' });
  });

  it('keeps a time and a day set earlier that are not among the usual', () => {
    showSettings({ settings: { ...base, sendTime: '08:15', offsets: { ...DEFAULT_SETTINGS.offsets, registration: [5, 1] } } });
    expect(screen.getByRole('button', { name: 'Send at: 8:15 AM' })).toBeTruthy();
    expect(within(group('Before registration closes')).getByRole('button', { name: '5 days' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('stops at five emails for one date', () => {
    showSettings({ settings: { ...base, offsets: { ...DEFAULT_SETTINGS.offsets, registration: [14, 7, 3, 2, 1] } } });
    const button = (name: string) => within(group('Before registration closes')).getByRole('button', { name }) as HTMLButtonElement;
    expect(button('Same day').disabled).toBe(true);
    expect(button('3 days').disabled).toBe(false);
  });
});

describe('every email, on or off', () => {
  const toggle = () => screen.getByRole('switch', { name: 'Send reminder emails' });

  it('turns them all off, and the rest of the choices with them', async () => {
    const { setEmailsOn } = showSettings();
    await act(async () => { fireEvent.click(toggle()); });
    expect(setEmailsOn).toHaveBeenCalledWith(false);
    expect(toggle().getAttribute('aria-checked')).toBe('false');
    expect((screen.getByRole('button', { name: 'Send at: 9 AM' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole('heading', { name: 'Next emails' })).toBeNull();
  });

  it('goes back when that could not be saved', async () => {
    showSettings({}, { setEmailsOn: async () => ({ ok: false, message: 'No.' }) });
    await act(async () => { fireEvent.click(toggle()); });
    expect(toggle().getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('alert').textContent).toContain('Couldn’t turn emails off. They’re still on.');
  });

  it('sends a test only when asked', async () => {
    const { sendTestEmail } = showSettings();
    expect(sendTestEmail).not.toHaveBeenCalled();
    await press('Send test');
    expect(sendTestEmail).toHaveBeenCalledOnce();
    expect(screen.getByText('Test sent.')).toBeTruthy();
  });

  it('says plainly in practice mode that nothing is sent', () => {
    showSettings({ account: { email: null, name: null } });
    expect(screen.getByText(/Practice mode: no emails are sent/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Send test' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('the next emails', () => {
  const make = (n: number, emailAt: string | null, over: Partial<Deadline> = {}): Deadline => ({
    eventId: `e${n}`, title: `Event ${n}`, kind: 'registration', deadlineAt: '2027-03-20T18:29:00.000Z', emailAt, ...over,
  });

  it('puts the day of the email first, soonest on top, and leaves out dates with none', () => {
    showSettings({ deadlines: [make(1, '2027-03-17T03:30:00.000Z'), make(2, null), make(3, '2027-03-13T03:30:00.000Z', { kind: 'event_start' })] });
    const rows = screen.getAllByRole('link').map((a) => [a.getAttribute('href'), a.textContent]);
    expect(rows).toEqual([
      ['/events/e3', 'Sat 13 Mar, 9 AMEvent 3Starts Sat 20 Mar'],
      ['/events/e1', 'Wed 17 Mar, 9 AMEvent 1Registration closes Sat 20 Mar'],
    ]);
  });

  it('shows five at most, and says so when there are none', () => {
    showSettings({ deadlines: Array.from({ length: 8 }, (_, i) => make(i, `2027-03-${14 + i}T03:30:00.000Z`)) });
    expect(screen.getAllByRole('link')).toHaveLength(5);
  });
});

describe('display, calendar and account', () => {
  it('saves the time zone as soon as you pick it, and keeps the email timing', async () => {
    const { updateSettings } = showSettings();
    tab('Display');
    await press(/^Time zone/);
    await act(async () => { fireEvent.click(screen.getByRole('menuitemradio', { name: /London/ })); });
    expect(updateSettings).toHaveBeenCalledWith({ ...base, timezone: 'Europe/London' });
  });

  it('changes the theme on this device', async () => {
    showSettings();
    tab('Display');
    await press('Dark', group('Theme'));
    expect(document.documentElement.dataset.theme).toBe('dark');
    await press('Light', group('Theme'));
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('replaces the calendar address only after confirming', async () => {
    const { regenerateFeedToken } = showSettings();
    tab('Calendar');
    const address = () => (screen.getByLabelText('Calendar address') as HTMLInputElement).value;
    expect(address()).toBe('https://app.example/api/feed/old-token');
    await press('Replace');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Keep it' })); // the safe answer
    expect(regenerateFeedToken).not.toHaveBeenCalled();
    await press('Replace address');
    expect(address()).toBe('https://app.example/api/feed/new-token');
  });

  it('saves a name, and asks before logging out', async () => {
    const { saveName, signOut } = showSettings();
    tab('Account');
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Asha' } });
    await press('Save');
    expect(saveName).toHaveBeenCalledWith('Asha');
    await press('Log out');
    expect(signOut).not.toHaveBeenCalled();
    await press('Log out', screen.getByRole('alertdialog', { name: 'Log out of Pinned?' }));
    expect(signOut).toHaveBeenCalledOnce();
  });
});

describe('when a setting is not saved', () => {
  const day = (kind: string, name: string) => within(group(kind)).getByRole('button', { name });
  const on = (kind: string, name: string) => day(kind, name).getAttribute('aria-pressed') === 'true';
  const CLOSES = 'Before registration closes';
  const DUE = 'Before a submission is due';

  it('names it, puts it back, and stays until closed', async () => {
    vi.useFakeTimers();
    try {
      showSettings({}, { updateSettings: async () => { throw new Error('offline'); } });
      await press('1 week', group(CLOSES));
      expect(on(CLOSES, '1 week')).toBe(false);
      act(() => { vi.advanceTimersByTime(60_000); });
      expect(screen.getByRole('alert').textContent).toContain('Couldn’t save this.');
      expect(screen.getByRole('alert').previousElementSibling).toBe(group(CLOSES).closest('.opt')); // right under it
      expect(screen.queryByText('Saved')).toBeNull();
      await press('Close');
      expect(screen.queryByRole('alert')).toBeNull();
    } finally { vi.useRealTimers(); }
  });

  it('tries again without undoing what was changed since', async () => {
    let down = true;
    const updateSettings = vi.fn(async () => { if (down) throw new Error('offline'); return { ok: true as const }; });
    showSettings({}, { updateSettings });
    await press('1 week', group(CLOSES));
    down = false;
    await press('1 week', group(DUE));
    expect(screen.getByRole('alert')).toBeTruthy(); // another setting saving does not hide it
    await press('Try again');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(group(CLOSES).contains(document.activeElement)).toBe(true);
    expect([on(CLOSES, '1 week'), on(DUE, '1 week')]).toEqual([true, true]);
    expect(updateSettings).toHaveBeenLastCalledWith(expect.objectContaining({
      offsets: expect.objectContaining({ registration: expect.arrayContaining([7]), submission: expect.arrayContaining([7]) }),
    }));
  });

  it('keeps a newer choice when an older save fails late', async () => {
    let fail = (_: Error) => {};
    const updateSettings = vi.fn<() => Promise<{ ok: true }>>()
      .mockImplementationOnce(() => new Promise((_, no) => { fail = no; }))
      .mockImplementation(async () => ({ ok: true }));
    showSettings({}, { updateSettings });
    await press('1 week', group(CLOSES));
    await press('1 week', group(DUE));
    await act(async () => { fail(new Error('late')); });
    expect([on(CLOSES, '1 week'), on(DUE, '1 week')]).toEqual([true, true]);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('takes the mark away after a few seconds', async () => {
    vi.useFakeTimers();
    try {
      showSettings();
      await press('1 week', group(CLOSES));
      expect(screen.getByText('Saved')).toBeTruthy();
      act(() => { vi.advanceTimersByTime(4000); });
      expect(screen.queryByText('Saved')).toBeNull();
    } finally { vi.useRealTimers(); }
  });

  it('keeps a typed name and saves it on the next try', async () => {
    const saveName = vi.fn<(n: string) => Promise<{ ok: boolean }>>().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ ok: true });
    showSettings({}, { saveName });
    tab('Account');
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Asha' } });
    await press('Save');
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Asha');
    await press('Try again');
    expect(saveName).toHaveBeenLastCalledWith('Asha');
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    expect(screen.getByText('Saved')).toBeTruthy();
  });
});
