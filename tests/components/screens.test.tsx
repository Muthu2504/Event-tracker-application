// @vitest-environment jsdom
import './setup';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Library } from '@/components/events/Library';
import type { EventActions } from '@/components/events/actions-type';
import { LoginForm } from '@/components/LoginForm';
import { SettingsForm } from '@/components/SettingsForm';
import { DEFAULT_SETTINGS } from '@/lib/domain/reminders';
import { IST } from '../fixtures';
import { harness, NOW } from './harness';

const ID = '3f1b2c4d-1111-4222-8333-44445555777';

async function library(inputs: Record<string, unknown>[], over: Partial<EventActions> = {}) {
  const h = harness();
  for (const [i, input] of inputs.entries()) {
    await h.actions.createEvent({ timezone: IST, ...input }, { requestId: `${ID}${i}` });
  }
  const events = await h.store.listEvents();
  render(<Library events={events} userTz={IST} now={NOW} actions={{ ...h.actions, ...over }} warning={null} />);
  return h;
}
const offline = () => Promise.reject(new Error('offline'));

describe('Library when the connection drops', () => {
  it('puts the status back', async () => {
    await library([{ title: 'A' }], { setStatus: offline, listEvents: offline });
    fireEvent.click(screen.getByRole('button', { name: 'A' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mark registered' }));
    await screen.findByText('Something went wrong. Try again.');
    expect(screen.getByRole('button', { name: 'Mark registered' })).toBeTruthy();
  });

  it('puts a deleted event back', async () => {
    await library([{ title: 'A' }], { deleteEvent: offline, listEvents: offline });
    fireEvent.click(screen.getByRole('button', { name: 'A' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete A' }));
    await screen.findByText('Something went wrong. Try again.');
    expect(screen.getByRole('button', { name: 'A' })).toBeTruthy();
  });
});

describe('Library details', () => {
  it('filters from a sheet and resets', async () => {
    await library([{ title: 'Paid one', feeType: 'paid' }, { title: 'Free one', feeType: 'free' }]);
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
    const sheet = screen.getByRole('dialog', { name: 'Filters' });
    fireEvent.click(within(within(sheet).getByRole('group', { name: 'Cost' })).getByRole('checkbox', { name: 'Free' }));
    expect(screen.queryByRole('button', { name: 'Paid one' })).toBeNull();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Clear all' }));
    expect(screen.getByRole('button', { name: 'Paid one' })).toBeTruthy();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Show 2 events' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('collapses a long description, and Esc returns focus to the card', async () => {
    await library([{ title: 'Long', description: 'line\n'.repeat(12) }]);
    const title = screen.getByRole('button', { name: 'Long' });
    title.focus();
    fireEvent.click(title);
    const panel = screen.getByRole('dialog', { name: 'Long' });
    const more = within(panel).getByRole('button', { name: 'Read more' });
    fireEvent.click(more);
    expect(more.textContent).toBe('Show less');
    fireEvent.keyDown(panel, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(title);
  });

  it('saves once on a double submit', async () => {
    const h = harness();
    const create = vi.fn(h.actions.createEvent);
    await library([], { createEvent: create });
    fireEvent.keyDown(window, { key: 'n' });
    const form = screen.getByRole('dialog', { name: 'Add event' });
    fireEvent.change(within(form).getByLabelText('Title'), { target: { value: 'Once' } });
    const save = within(form).getByRole('button', { name: 'Save event' });
    fireEvent.click(save);
    fireEvent.submit(save.closest('form')!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(create).toHaveBeenCalledTimes(1);
  });
});

describe('sign-in', () => {
  const start = async (confirm = vi.fn(async () => ({ ok: false, message: 'That code is wrong or has expired.' }))) => {
    const request = vi.fn(async () => ({ ok: true, message: '' }));
    render(<LoginForm requestCode={request} confirmCode={confirm} />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'me@example.com' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Send code' })); });
    return { request, confirm };
  };

  it('accepts a pasted code, submits it and clears a wrong one', async () => {
    const { confirm } = await start();
    await act(async () => { fireEvent.change(screen.getByLabelText('Digit 1'), { target: { value: '123456' } }); });
    expect(confirm).toHaveBeenCalledWith('me@example.com', '123456');
    expect(screen.getByText('That code is wrong or has expired.')).toBeTruthy();
    expect((screen.getByLabelText('Digit 1') as HTMLInputElement).value).toBe('');
  });

  it('waits before resending and lets the email be changed', async () => {
    await start();
    expect((screen.getByRole('button', { name: 'Resend in 30s' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Change email' }));
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('me@example.com');
  });
});

describe('settings screen', () => {
  const setup = () => {
    const updateSettings = vi.fn(async () => ({ ok: true as const }));
    const regenerateFeedToken = vi.fn(async () => 'new-token');
    render(<SettingsForm timezone={IST} sendTime="09:00" offsets={DEFAULT_SETTINGS.offsets} feedToken="old-token"
      appUrl="https://app.example" updateSettings={updateSettings} regenerateFeedToken={regenerateFeedToken} signOut={vi.fn()} />);
    return { updateSettings, regenerateFeedToken };
  };

  it('changes only the timezone, and keeps the reminder timing as it was', async () => {
    const { updateSettings } = setup();
    fireEvent.change(screen.getByLabelText('Timezone'), { target: { value: 'Europe/London' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save timezone' })); });
    expect(updateSettings).toHaveBeenCalledWith({ timezone: 'Europe/London', sendTime: '09:00', offsets: DEFAULT_SETTINGS.offsets });
  });

  it('sends reminder timing to its own page instead of repeating it', () => {
    setup();
    expect(screen.queryByLabelText('Registration: days before')).toBeNull();
    expect(screen.getByRole('link', { name: 'Reminders page' }).getAttribute('href')).toBe('/reminders');
  });

  it('replaces the feed address only after confirming', async () => {
    const { regenerateFeedToken } = setup();
    const address = screen.getByLabelText('Calendar feed address') as HTMLInputElement;
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate' }));
    expect(regenerateFeedToken).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Replace address' })); });
    expect(address.value).toBe('https://app.example/api/feed/new-token');
  });
});
