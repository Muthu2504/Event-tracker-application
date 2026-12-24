// @vitest-environment jsdom
import './setup';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Home } from '@/components/home/Home';
import { IST } from '../fixtures';
import { harness, NOW } from './harness';

const id = (i: number) => `3f1b2c4d-1111-4222-8333-${String(i).padStart(12, '0')}`;

async function setup(inputs: Record<string, unknown>[] = []) {
  const h = harness();
  for (const [i, input] of inputs.entries()) await h.actions.createEvent({ timezone: IST, ...input }, { requestId: id(i + 1) });
  render(<Home events={await h.store.listEvents()} userTz={IST} now={NOW} actions={h.actions} warning={null} practice={false} />);
  return h;
}
const openByHand = async () => {
  await act(async () => { window.dispatchEvent(new Event('pinned:add')); });
  return screen.getByRole('dialog', { name: 'Add event' });
};
const set = (scope: HTMLElement, label: string, value: string) =>
  fireEvent.change(within(scope).getByLabelText(label), { target: { value } });
const save = (scope: HTMLElement) => fireEvent.click(within(scope).getByRole('button', { name: 'Save event' }));
const click = (name: string, scope: HTMLElement = document.body) =>
  act(async () => { fireEvent.click(within(scope).getByRole('button', { name })); });

describe('adding an event by hand', () => {
  it('opens with N, and starts in the link field', async () => {
    await setup();
    fireEvent.keyDown(window, { key: 'n' });
    const dialog = screen.getByRole('dialog', { name: 'Add event' });
    expect(document.activeElement).toBe(within(dialog).getByLabelText('Event link or message'));
  });

  it('asks for link, title and the two main dates first, with the rest under More details', async () => {
    await setup();
    const dialog = await openByHand();
    expect(within(dialog).getByRole('group', { name: 'Type', hidden: true }).closest('.more-details-body')).toBeTruthy();
    for (const label of ['Title', 'Event link or message', 'Registration closes', 'Starts']) {
      expect(within(dialog).getByLabelText(label).closest('.more-details-body')).toBeNull();
    }
  });

  it('saves, says when reminders will arrive, and shows it on Home', async () => {
    const h = await setup();
    const dialog = await openByHand();
    set(dialog, 'Title', 'Build Weekend');
    set(dialog, 'Registration closes', '2027-03-20');
    save(dialog);
    await screen.findByText('Saved. Reminders set for 17 Mar and 19 Mar.');
    expect(await screen.findByRole('heading', { level: 1, name: /Build Weekend/ })).toBeTruthy();
    expect(await h.store.listEvents()).toHaveLength(1);
  });

  it('keeps what was typed, ties the problem to its field and goes there', async () => {
    await setup();
    const dialog = await openByHand();
    set(dialog, 'Title', 'Keep me');
    set(dialog, 'Event link or message', 'not a link');
    save(dialog);
    const problem = await screen.findByText("That doesn't look like a link.");
    const link = within(dialog).getByLabelText('Event link or message');
    expect(link.getAttribute('aria-invalid')).toBe('true');
    expect(link.getAttribute('aria-describedby')).toBe(problem.id);
    expect(document.activeElement).toBe(link);
    set(dialog, 'Event link or message', 'https://a.com');
    expect(link.getAttribute('aria-invalid')).toBe('false'); // gone as soon as it is being fixed
    expect((within(dialog).getByLabelText('Title') as HTMLInputElement).value).toBe('Keep me');
  });

  it('warns about a saved link and can save anyway', async () => {
    const h = await setup([{ title: 'First', sourceUrl: 'https://a.com/e' }]);
    const dialog = await openByHand();
    set(dialog, 'Title', 'Second');
    set(dialog, 'Event link or message', 'https://a.com/e');
    save(dialog);
    await screen.findByText('You already saved this link.');
    fireEvent.click(screen.getByRole('button', { name: 'Save anyway' }));
    await waitFor(async () => expect(await h.store.listEvents()).toHaveLength(2));
  });

  it('opens More details when the problem is in there', async () => {
    await setup();
    const dialog = await openByHand();
    set(dialog, 'Title', 'A');
    set(dialog, 'Registration opens', '2027-04-01');
    set(dialog, 'Registration closes', '2027-03-20');
    const details = within(dialog).getByRole('button', { name: 'More details' });
    expect(details.getAttribute('aria-expanded')).toBe('false');
    save(dialog);
    await within(dialog).findByText('Registration opens after it closes.');
    expect(details.getAttribute('aria-expanded')).toBe('true');
  });

  it('says what is wrong with a too long tag', async () => {
    await setup();
    const dialog = await openByHand();
    set(dialog, 'Title', 'A');
    set(dialog, 'Tags, separated by commas', 'x'.repeat(60));
    save(dialog);
    await waitFor(() => expect(within(dialog).getByLabelText('Tags, separated by commas').getAttribute('aria-invalid')).toBe('true'));
  });

  it('accepts an amount with commas, and ignores it for a free event', async () => {
    const h = await setup();
    let dialog = await openByHand();
    set(dialog, 'Title', 'Paid one');
    fireEvent.click(within(dialog).getByRole('button', { name: 'More details' }));
    fireEvent.click(within(within(dialog).getByRole('group', { name: 'Cost' })).getByRole('checkbox', { name: 'Paid' }));
    set(dialog, 'Amount', '2,500');
    save(dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    dialog = await openByHand();
    set(dialog, 'Title', 'Free one');
    fireEvent.click(within(dialog).getByRole('button', { name: 'More details' }));
    fireEvent.click(within(within(dialog).getByRole('group', { name: 'Cost' })).getByRole('checkbox', { name: 'Paid' }));
    set(dialog, 'Amount', 'oops');
    fireEvent.click(within(within(dialog).getByRole('group', { name: 'Cost' })).getByRole('checkbox', { name: 'Free' }));
    save(dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const events = await h.store.listEvents();
    expect(events.find((e) => e.title === 'Paid one')!.feeAmount).toBe(2500);
    expect(events.find((e) => e.title === 'Free one')!.feeAmount).toBeNull();
  });

  it('offers to add a date when there is none', async () => {
    await setup();
    const dialog = await openByHand();
    set(dialog, 'Title', 'Undated');
    await click('Save event', dialog);
    await click('Add date');
    expect((within(screen.getByRole('dialog', { name: 'Edit event' })).getByLabelText('Title') as HTMLInputElement).value).toBe('Undated');
  });
});

describe('leaving the add sheet', () => {
  it('closes at once when nothing was typed', async () => {
    await setup();
    await act(async () => { window.dispatchEvent(new Event('pinned:add')); });
    await click('Cancel', screen.getByRole('dialog', { name: 'Add event' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each(['Cancel', 'Close'])('asks before %s throws away what you typed', async (how) => {
    await setup();
    const dialog = await openByHand();
    set(dialog, 'Title', 'Half typed');
    await click(how, dialog);
    const ask = () => screen.getByRole('alertdialog', { name: 'Discard this event?' });
    await click('Keep editing', ask());
    expect((within(dialog).getByLabelText('Title') as HTMLInputElement).value).toBe('Half typed');
    await click(how, dialog);
    await click('Discard', ask());
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
