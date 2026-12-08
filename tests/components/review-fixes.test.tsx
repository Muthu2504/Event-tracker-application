// @vitest-environment jsdom
import './setup';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmAction } from '@/components/ConfirmAction';
import type { EventActions } from '@/components/events/actions-type';
import { Library } from '@/components/events/Library';
import { LoginForm } from '@/components/LoginForm';
import { SettingsForm } from '@/components/SettingsForm';
import { DEFAULT_SETTINGS } from '@/lib/domain/reminders';
import { IST } from '../fixtures';
import { harness, NOW } from './harness';

const ID = '3f1b2c4d-1111-4222-8333-44445555888';
const offline = () => Promise.reject(new Error('offline'));

async function library(inputs: Record<string, unknown>[], over: Partial<EventActions> = {}) {
  const h = harness();
  for (const [i, input] of inputs.entries()) {
    await h.actions.createEvent({ timezone: IST, ...input }, { requestId: `${ID}${i}` });
  }
  const events = await h.store.listEvents();
  render(<Library events={events} userTz={IST} now={NOW} actions={{ ...h.actions, ...over }} warning={null} />);
  return h;
}
const openDetail = (title: string) => {
  fireEvent.click(screen.getByRole('button', { name: title }));
  return screen.getByRole('dialog', { name: title });
};
const set = (scope: HTMLElement, label: string, value: string) =>
  fireEvent.change(within(scope).getByLabelText(label), { target: { value } });
const value = (scope: HTMLElement, label: string) => (within(scope).getByLabelText(label) as HTMLInputElement).value;

describe('detail panel', () => {
  it('shows messages inside the panel, where they can be seen', async () => {
    await library([{ title: 'A' }], { updateEvent: offline });
    const panel = openDetail('A');
    fireEvent.click(within(panel).getByRole('tab', { name: 'Notes' }));
    set(panel, 'Your notes', 'draft');
    fireEvent.click(within(panel).getByRole('button', { name: 'Save notes' }));
    await within(panel).findByText('Something went wrong. Try again.');
  });

  it('keeps unsaved notes through close, reopen and Edit', async () => {
    await library([{ title: 'A' }]);
    let panel = openDetail('A');
    fireEvent.click(within(panel).getByRole('tab', { name: 'Notes' }));
    set(panel, 'Your notes', 'not saved yet');
    fireEvent.keyDown(panel, { key: 'Escape' });
    panel = openDetail('A');
    expect(value(panel, 'Your notes')).toBe('not saved yet');
    fireEvent.click(within(panel).getByRole('button', { name: 'Edit' }));
    expect(value(screen.getByRole('dialog', { name: 'Edit event' }), 'Notes')).toBe('not saved yet');
  });

  it('does not undo changes made elsewhere when saving notes', async () => {
    const h = await library([{ title: 'A' }]);
    const [event] = await h.store.listEvents();
    await h.store.updateEvent(event.id, { status: 'registered', organizer: 'Added on phone' });
    const panel = openDetail('A');
    fireEvent.click(within(panel).getByRole('tab', { name: 'Notes' }));
    set(panel, 'Your notes', 'from laptop');
    fireEvent.click(within(panel).getByRole('button', { name: 'Save notes' }));
    await within(panel).findByText('Notes saved.');
    expect((await h.store.listEvents())[0]).toMatchObject({
      status: 'registered', organizer: 'Added on phone', notes: 'from laptop',
    });
  });

  it('keeps the current status when the edit form is saved', async () => {
    const h = await library([{ title: 'A' }]);
    fireEvent.click(within(openDetail('A')).getByRole('button', { name: 'Edit' }));
    const [event] = await h.store.listEvents();
    await h.store.updateEvent(event.id, { status: 'registered' });
    fireEvent.click(screen.getByRole('button', { name: 'Save event' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((await h.store.listEvents())[0].status).toBe('registered');
  });
});

describe('a tab left open', () => {
  it('catches up on time and data when it is seen again', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const h = await library([{ title: 'A', registrationClose: '2027-03-13' }]);
      await h.actions.createEvent({ timezone: IST, title: 'From phone' }, { requestId: `${ID}9` });
      vi.setSystemTime(Date.now() + 3 * 86_400_000);
      await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
      expect(screen.queryByRole('heading', { name: 'This week' })).toBeNull();
      expect(screen.getByRole('button', { name: 'From phone' })).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('add form', () => {
  const form = () => {
    fireEvent.keyDown(window, { key: 'n' });
    return screen.getByRole('dialog', { name: 'Add event' });
  };
  const save = (f: HTMLElement) => fireEvent.click(within(f).getByRole('button', { name: 'Save event' }));
  const details = (f: HTMLElement) => f.querySelector('details') as HTMLDetailsElement;

  it('starts in the Title field', async () => {
    await library([]);
    const f = form();
    expect(document.activeElement).toBe(within(f).getByLabelText('Title'));
  });

  it('opens More details when the problem is in there', async () => {
    await library([]);
    const f = form();
    set(f, 'Title', 'A');
    set(f, 'Registration opens', '2027-04-01');
    set(f, 'Registration closes', '2027-03-20');
    expect(details(f).open).toBe(false);
    save(f);
    await within(f).findByText('Registration opens after it closes.');
    expect(details(f).open).toBe(true);
  });

  it('says what is wrong with a too long tag', async () => {
    await library([]);
    const f = form();
    set(f, 'Title', 'A');
    set(f, 'Tags, separated by commas', 'x'.repeat(60));
    save(f);
    await waitFor(() => expect(within(f).getByLabelText('Tags, separated by commas').getAttribute('aria-invalid')).toBe('true'));
  });

  it('accepts an amount with commas, and ignores it for a free event', async () => {
    const h = await library([]);
    let f = form();
    set(f, 'Title', 'Paid one');
    fireEvent.click(within(within(f).getByRole('group', { name: 'Fee' })).getByRole('checkbox', { name: 'Paid' }));
    set(f, 'Amount', '2,500');
    save(f);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    f = form();
    set(f, 'Title', 'Free one');
    fireEvent.click(within(within(f).getByRole('group', { name: 'Fee' })).getByRole('checkbox', { name: 'Paid' }));
    set(f, 'Amount', 'oops');
    fireEvent.click(within(within(f).getByRole('group', { name: 'Fee' })).getByRole('checkbox', { name: 'Free' }));
    save(f);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const events = await h.store.listEvents();
    expect(events.find((e) => e.title === 'Paid one')!.feeAmount).toBe(2500);
    expect(events.find((e) => e.title === 'Free one')!.feeAmount).toBeNull();
  });
});

describe('Undo', () => {
  it('stays after another change', async () => {
    await library([{ title: 'A' }, { title: 'B' }]);
    openDetail('A');
    fireEvent.click(screen.getByRole('button', { name: 'Delete A' }));
    await screen.findByText('Event deleted.');
    openDetail('B');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Mark interested', hidden: true })); });
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
  });
});

describe('failed requests', () => {
  it('lets sign-in be tried again', async () => {
    render(<LoginForm requestCode={offline} confirmCode={async () => undefined} />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'me@example.com' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Send code' })); });
    expect(screen.getByText("Couldn't reach the server. Try again.")).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Send code' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('keeps the email action button', async () => {
    render(<ConfirmAction label="Snooze 1 day" confirm={offline} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Snooze 1 day' })); });
    expect(screen.getByText("That didn't work. Try again.")).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Snooze 1 day' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('says when the feed address was not replaced', async () => {
    render(<SettingsForm timezone={IST} sendTime="09:00" offsets={DEFAULT_SETTINGS.offsets} feedToken="old" appUrl="https://a.example"
      updateSettings={async () => ({ ok: true })} regenerateFeedToken={offline} signOut={async () => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Replace address' })); });
    expect(screen.getByText("Couldn't replace the address. Try again.")).toBeTruthy();
  });
});
