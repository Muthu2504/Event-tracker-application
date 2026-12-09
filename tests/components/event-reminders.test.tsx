// @vitest-environment jsdom
import './setup';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Library } from '@/components/events/Library';
import { IST } from '../fixtures';
import { harness, NOW } from './harness';

// Registers closes Sunday 14 March; now is Friday 12 March, 10:00.
async function openReminders() {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  const h = harness();
  await h.actions.createEvent({ timezone: IST, title: 'Soon', registrationClose: '2027-03-14' }, { requestId: '3f1b2c4d-1111-4222-8333-444455559990' });
  render(<Library events={await h.store.listEvents()} userTz={IST} now={NOW} actions={h.actions} warning={null} />);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^Soon/ })); });
  fireEvent.click(screen.getByRole('tab', { name: 'Reminders' }));
  return h;
}
const panel = () => screen.getByRole('complementary', { name: 'Event details' });
const addForm = () => within(screen.getByRole('group', { name: 'Add a reminder' }));
afterEach(() => vi.unstubAllGlobals());

describe('adding your own reminder', () => {
  it('adds one at the date and time you give, and lets you remove it', async () => {
    await openReminders();
    expect(within(panel()).queryByRole('group', { name: 'Add a reminder' })).toBeNull();
    fireEvent.click(within(panel()).getByRole('button', { name: 'Add reminder' }));
    fireEvent.change(addForm().getByLabelText('Date'), { target: { value: '13 Mar 2027' } });
    fireEvent.blur(addForm().getByLabelText('Date'));
    fireEvent.change(addForm().getByLabelText('Time'), { target: { value: '6 pm' } });
    await act(async () => { fireEvent.click(addForm().getByRole('button', { name: 'Add' })); });

    expect(within(panel()).getByText(/Mar 13, 6:00 PM/)).toBeTruthy();
    expect(within(panel()).getByText(/Added by you/)).toBeTruthy();
    expect(within(panel()).queryByRole('group', { name: 'Add a reminder' })).toBeNull();

    await act(async () => { fireEvent.click(within(panel()).getByRole('button', { name: 'Remove reminder' })); });
    expect(within(panel()).queryByText(/Mar 13, 6:00 PM/)).toBeNull();
  });

  it('says why when the time is no good, and keeps what you typed', async () => {
    await openReminders();
    fireEvent.click(within(panel()).getByRole('button', { name: 'Add reminder' }));
    fireEvent.change(addForm().getByLabelText('Date'), { target: { value: '1 Mar 2027' } });
    fireEvent.blur(addForm().getByLabelText('Date'));
    fireEvent.change(addForm().getByLabelText('Time'), { target: { value: '6 pm' } });
    await act(async () => { fireEvent.click(addForm().getByRole('button', { name: 'Add' })); });
    expect(addForm().getByRole('alert').textContent).toBe('That time has already passed.');
    expect((addForm().getByLabelText('Date') as HTMLInputElement).value).toBe('Mar 1, 2027');
  });

  it('will not add before a date and time are chosen', async () => {
    await openReminders();
    fireEvent.click(within(panel()).getByRole('button', { name: 'Add reminder' }));
    expect((addForm().getByRole('button', { name: 'Add' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('only offers what applies, so no registration reminder once you have registered', async () => {
    const h = await openReminders();
    const id = (await h.store.listEvents())[0].id;
    await act(async () => { await h.actions.setStatus(id, 'registered'); });
    cleanup();
    render(<Library events={await h.store.listEvents()} userTz={IST} now={NOW} actions={h.actions} warning={null} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^Soon/ })); });
    fireEvent.click(screen.getByRole('tab', { name: 'Reminders' }));
    expect(within(panel()).queryByRole('button', { name: 'Add reminder' })).toBeNull();
  });

  it('can be cancelled', async () => {
    await openReminders();
    fireEvent.click(within(panel()).getByRole('button', { name: 'Add reminder' }));
    fireEvent.click(addForm().getByRole('button', { name: 'Cancel' }));
    expect(within(panel()).queryByRole('group', { name: 'Add a reminder' })).toBeNull();
  });
});
