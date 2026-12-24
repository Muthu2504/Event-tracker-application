// @vitest-environment jsdom
import './setup';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EventPage } from '@/components/events/EventPage';
import { IST } from '../fixtures';
import { harness, NOW } from './harness';

// Registration closes Sunday 14 March; now is Friday 12 March, 10:00.
async function open(input: Record<string, unknown> = {}, props: Partial<Parameters<typeof EventPage>[0]> = {}) {
  const h = harness();
  await h.actions.createEvent({ timezone: IST, title: 'Soon', registrationClose: '2027-03-14', ...input }, { requestId: '3f1b2c4d-1111-4222-8333-444455559990' });
  const events = await h.store.listEvents();
  render(<EventPage events={events} eventId={events[0].id} userTz={IST} now={NOW} actions={h.actions} practice={false} navigate={vi.fn()} {...props} />);
  await act(async () => {}); // the reminders arrive
  return h;
}
const row = (name: string) => screen.getByText(name, { selector: 'li b' }).closest('li')!;
const addForm = () => within(screen.getByRole('group', { name: 'Add a reminder' }));
const press = (name: string) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
async function add(text: string) {
  await press('Add a reminder');
  fireEvent.change(addForm().getByLabelText('Date and time'), { target: { value: text } });
  fireEvent.blur(addForm().getByLabelText('Date and time'));
  await act(async () => { fireEvent.click(addForm().getByRole('button', { name: 'Add' })); });
}

describe('dates and their emails', () => {
  it('says how many emails are coming and when the next one goes out', async () => {
    await open({ registrationClose: '2027-03-20' });
    expect(row('Registration closes').textContent).toContain('2 emails, next Wed 17 Mar, 9 AM');
  });

  it('says so when one is on its way', async () => {
    await open();
    expect(row('Registration closes').textContent).toContain('Email on its way');
  });

  it('turns emails off for one date, and back on', async () => {
    const h = await open();
    const toggle = () => screen.getByRole('switch', { name: 'Email me before: Registration closes' });
    await act(async () => { fireEvent.click(toggle()); });
    await waitFor(async () => expect((await h.store.listEvents())[0].disabledReminders).toContain('registration'));
    expect(toggle().getAttribute('aria-checked')).toBe('false');
    expect(row('Registration closes').textContent).toContain('No email');
    await act(async () => { fireEvent.click(toggle()); });
    await waitFor(async () => expect((await h.store.listEvents())[0].disabledReminders).not.toContain('registration'));
    expect(toggle().getAttribute('aria-checked')).toBe('true');
  });

  it('explains a date whose emails wait for you to register, with no switch to puzzle over', async () => {
    await open({ eventStart: '2027-03-20' });
    expect(row('Starts').textContent).toContain('Emails start once you’re registered');
    expect(within(row('Starts')).queryByRole('switch')).toBeNull();
  });

  it('shows a registration you have done as done', async () => {
    await open({ status: 'registered' });
    expect(row('Registered').textContent).toContain('Done');
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add a reminder' })).toBeNull();
  });

  it('says plainly in practice mode, and when all emails are off, that none are sent', async () => {
    await open({}, { practice: true });
    expect(screen.getByText(/Practice mode.*no emails are sent/)).toBeTruthy();
    document.body.innerHTML = '';
    await open({}, { emailsOn: false });
    expect(screen.getByText(/Reminder emails are off for every event/)).toBeTruthy();
  });

  it('plans nothing for an event that is over or that you skipped', async () => {
    await open({ registrationClose: null, eventStart: '2027-03-01', eventEnd: '2027-03-02' });
    expect(row('Starts').textContent).toContain('Passed');
    expect(screen.queryByRole('button', { name: 'Add a reminder' })).toBeNull();
    document.body.innerHTML = '';
    await open({ status: 'skipped' });
    expect(row('Registration closes').textContent).toContain('No email');
    expect(screen.queryByRole('switch')).toBeNull();
  });
});

describe('a reminder of your own', () => {
  const mine = () => screen.queryByRole('list', { name: 'Reminders you added' });

  it('is added at the date and time you give', async () => {
    await open();
    expect(screen.queryByRole('group', { name: 'Add a reminder' })).toBeNull();
    await add('13 Mar 2027 6 pm');
    expect(mine()!.textContent).toContain('You added Sat 13 Mar, 6 PM');
    expect(screen.queryByRole('group', { name: 'Add a reminder' })).toBeNull();
  });

  it('can be removed, and brought back', async () => {
    await open();
    await add('13 Mar 2027 6 pm');
    await press('Remove the reminder for Sat 13 Mar, 6 PM');
    expect(mine()).toBeNull();
    expect(screen.getByText('Reminder removed.')).toBeTruthy();
    await press('Undo');
    expect(mine()!.textContent).toContain('Sat 13 Mar, 6 PM');
  });

  it('says why the time is no good, next to the field, and keeps what you typed', async () => {
    await open();
    await add('1 Mar 2027 6 pm');
    const problem = addForm().getByRole('alert');
    const field = addForm().getByLabelText('Date and time') as HTMLInputElement;
    expect(problem.textContent).toBe('That time has already passed.');
    expect(field.getAttribute('aria-describedby')).toBe(problem.id);
    expect(field.value).toBe('1 Mar 2027, 6 PM');
  });

  it('waits for a date, and can be cancelled', async () => {
    await open();
    await press('Add a reminder');
    expect((addForm().getByRole('button', { name: 'Add' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(addForm().getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('group', { name: 'Add a reminder' })).toBeNull();
  });

  it('does not offer dates that have passed', async () => {
    await open({ registrationClose: '2027-03-01', submissionDeadline: '2027-03-20', status: 'registered' });
    await press('Add a reminder');
    expect(addForm().queryByRole('radio', { name: /Registration/ })).toBeNull();
  });
});
