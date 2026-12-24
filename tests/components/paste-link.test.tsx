// @vitest-environment jsdom
import './setup';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Home } from '@/components/home/Home';
import type { LinkResult } from '@/lib/server/link-reader';
import { IST } from '../fixtures';
import { harness, NOW } from './harness';


async function open(read: (link: string) => Promise<LinkResult>) {
  const h = harness();
  h.actions.readLink = read;
  render(<Home events={[]} userTz={IST} now={NOW} actions={h.actions} warning={null} practice={false} />);
  await act(async () => { window.dispatchEvent(new Event('pinned:add')); });
  return within(screen.getByRole('dialog', { name: 'Add event' }));
}
const LINK = 'https://events.example.com/jam';
const paste = (form: ReturnType<typeof within>, text = LINK) =>
  act(async () => { fireEvent.paste(form.getByLabelText('Event link or message'), { clipboardData: { getData: () => text } }); });
const value = (form: ReturnType<typeof within>, label: string) => (form.getByLabelText(label) as HTMLInputElement).value;

describe('pasting an event link', () => {
  it('fills the empty fields and says what it filled', async () => {
    const read = vi.fn(async (): Promise<LinkResult> => ({ ok: true, info: { title: 'Type Jam', eventStart: '2027-04-10', organizer: 'Studio North', type: 'workshop' } }));
    const form = await open(read);
    await paste(form);
    expect(read).toHaveBeenCalledWith(LINK);
    expect(value(form, 'Title')).toBe('Type Jam');
    expect(value(form, 'Organiser')).toBe('Studio North');
    expect(form.getByText('Filled in from the page')).toBeTruthy();
    expect(form.getByText('Title, dates, organiser and details. Check before you save.')).toBeTruthy();
    expect(form.getByRole('button', { name: /More details.*2 filled in/ })).toBeTruthy(); // the ones out of sight
  });

  it('asks when registration closes, since pages do not say', async () => {
    const form = await open(async () => ({ ok: true, info: { title: 'Type Jam', eventStart: '2027-04-10' } }));
    await paste(form);
    expect(form.getByText(/No closing date found.*we’ll email you before it starts/)).toBeTruthy();
    await act(async () => { fireEvent.click(form.getByRole('button', { name: 'Save event' })); });
    expect(await screen.findByText('Saved. Reminder set for 9 Apr.')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Add deadline' })).toBeTruthy();
  });

  it('fills the deadline and cost, and shows where the date came from until you change it', async () => {
    const quote = 'From the page: “Register by 12 April, 6 PM IST”.';
    const form = await open(async () => ({ ok: true, info: {
      title: 'Type Jam', registrationClose: '2027-04-12T12:30+00:00', eventStart: '2027-04-20T10:00', feeType: 'paid', feeAmount: '500', currency: 'USD',
      sources: { registrationClose: quote } } }));
    await paste(form);
    expect(value(form, 'Registration closes')).toBe('12 Apr 2027, 6 PM'); // in your own time zone
    expect(form.getByText(quote)).toBeTruthy();
    expect(form.getByText('From the page. It gives no time zone, so this uses yours.')).toBeTruthy();
    expect(value(form, 'Amount')).toBe('500');
    expect(value(form, 'Currency')).toBe('USD');
    expect(form.getByText(/^Title, registration date, dates and cost\./)).toBeTruthy();
    fireEvent.change(form.getByLabelText('Registration closes'), { target: { value: '13 Apr 2027' } });
    fireEvent.blur(form.getByLabelText('Registration closes'));
    expect(form.queryByText(quote)).toBeNull();
  });

  it('says so when the site does not allow it', async () => {
    const form = await open(async () => ({ ok: false, notAllowed: true }));
    await paste(form);
    expect(form.getByText('This site doesn’t allow automatic reading')).toBeTruthy();
  });

  it('never replaces what you already typed', async () => {
    const form = await open(async () => ({ ok: true, info: { title: 'From the page' } }));
    fireEvent.change(form.getByLabelText('Title'), { target: { value: 'Mine' } });
    await paste(form);
    expect(value(form, 'Title')).toBe('Mine');
    expect(form.queryByText(/Filled in/)).toBeNull();
    const box = form.getByText('Nothing new on that page').closest('.reading')!; // an answer, even when there is nothing to add
    expect(box.className).toBe('reading'); // a state as a class once picked up the empty page's big spacing
  });

  it('reads the same link once, even when the field loses focus', async () => {
    const read = vi.fn(async (): Promise<LinkResult> => ({ ok: true, info: { title: 'T' } }));
    const form = await open(read);
    fireEvent.change(form.getByLabelText('Event link or message'), { target: { value: LINK } });
    await paste(form);
    await act(async () => { fireEvent.blur(form.getByLabelText('Event link or message')); });
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('reads a link typed in and left, and ignores text that is not a link', async () => {
    const read = vi.fn(async (): Promise<LinkResult> => ({ ok: true, info: { title: 'T' } }));
    const form = await open(read);
    await paste(form, 'hello');
    fireEvent.change(form.getByLabelText('Event link or message'), { target: { value: 'hello' } });
    await act(async () => { fireEvent.blur(form.getByLabelText('Event link or message')); });
    expect(read).not.toHaveBeenCalled();
    fireEvent.change(form.getByLabelText('Event link or message'), { target: { value: LINK } });
    await act(async () => { fireEvent.blur(form.getByLabelText('Event link or message')); });
    expect(read).toHaveBeenCalledWith(LINK);
  });

  it('shows that it is reading, then marks each field it filled until you change it', async () => {
    let done!: (r: LinkResult) => void;
    const form = await open(() => new Promise((resolve) => { done = resolve; }));
    await paste(form);
    expect(form.getByRole('status').textContent).toContain('Reading the page…');
    await act(async () => { done({ ok: true, info: { title: 'Type Jam', eventStart: '2027-04-10' } }); });
    expect(form.getByRole('status').textContent).toContain('Filled in from the page');
    const marked = (label: string) => form.getByLabelText(label).closest('.field')!.hasAttribute('data-filled');
    expect([marked('Title'), marked('Starts'), marked('Registration closes')]).toEqual([true, true, false]);
    fireEvent.change(form.getByLabelText('Title'), { target: { value: 'My own name' } });
    expect(marked('Title')).toBe(false);
  });

  it('can be cleared in one go, and brought back', async () => {
    const read = vi.fn(async (): Promise<LinkResult> => ({ ok: true, info: { title: 'Wrong one', eventStart: '2027-04-10' } }));
    const form = await open(read);
    expect(form.queryByRole('button', { name: 'Clear form' })).toBeNull(); // nothing to clear yet
    await paste(form);
    fireEvent.click(form.getByRole('button', { name: 'Clear form' }));
    expect([value(form, 'Title'), value(form, 'Starts'), value(form, 'Event link or message')]).toEqual(['', '', '']);
    expect(document.activeElement).toBe(form.getByLabelText('Event link or message'));
    expect(form.queryByRole('button', { name: 'Clear form' })).toBeNull();
    fireEvent.click(form.getByRole('button', { name: 'Undo' }));
    expect(value(form, 'Title')).toBe('Wrong one');
    fireEvent.click(form.getByRole('button', { name: 'Clear form' }));
    await paste(form); // the same link can be read again
    expect(value(form, 'Title')).toBe('Wrong one');
    expect(form.queryByRole('button', { name: 'Undo' })).toBeNull();
    fireEvent.click(form.getByRole('button', { name: 'Clear form' }));
    fireEvent.click(form.getByRole('button', { name: 'Cancel' })); // empty again, so nothing to ask
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('stays clear when a page being read answers late', async () => {
    let done!: (r: LinkResult) => void;
    const form = await open(() => new Promise((resolve) => { done = resolve; }));
    fireEvent.change(form.getByLabelText('Title'), { target: { value: 'Mine' } });
    await paste(form);
    fireEvent.click(form.getByRole('button', { name: 'Clear form' }));
    await act(async () => { done({ ok: true, info: { title: 'Late' } }); });
    expect(value(form, 'Title')).toBe('');
  });

  it('keeps the form usable when the page cannot be read', async () => {
    const form = await open(async () => ({ ok: false }));
    await paste(form);
    expect(form.getByText('Couldn’t read that page')).toBeTruthy();
    fireEvent.change(form.getByLabelText('Title'), { target: { value: 'By hand' } });
    expect(value(form, 'Title')).toBe('By hand');
  });

  it('keeps the form usable when reading throws', async () => {
    const form = await open(async () => { throw new Error('network'); });
    await paste(form);
    expect(form.getByText('Couldn’t read that page')).toBeTruthy();
  });
});

describe('pasting a message', () => {
  const MESSAGE = '*Type Jam 2027* 🎉\nDate: 10 April 2027\nTime: 10 AM\nRegister by 5 April 2027, 6 PM\nVenue: Alliance Hall, Chennai\nFee: ₹500';

  it('fills the form without sending the message anywhere', async () => {
    const read = vi.fn(async (): Promise<LinkResult> => ({ ok: false }));
    const form = await open(read);
    await paste(form, MESSAGE);
    expect(read).not.toHaveBeenCalled();
    expect(value(form, 'Title')).toBe('Type Jam 2027');
    expect(value(form, 'Registration closes')).toBe('5 Apr 2027, 6 PM');
    expect(value(form, 'Starts')).toBe('10 Apr 2027, 10 AM');
    expect(value(form, 'Place')).toBe('Alliance Hall, Chennai');
    expect(value(form, 'Event link or message')).toBe('');
    expect(form.getByText(/From your message: “Register by 5 April 2027, 6 PM”/)).toBeTruthy();
    expect(form.getByText('Filled in from your message')).toBeTruthy();
    await act(async () => { fireEvent.click(form.getByRole('button', { name: 'Save event' })); });
    expect(await screen.findByText(/^Saved\./)).toBeTruthy();
  });

  it('opens a link in it, and fills only what the message left out', async () => {
    const read = vi.fn(async (): Promise<LinkResult> => ({ ok: true, info: { title: 'Type Jam', organizer: 'Studio North', registrationClose: '2027-04-01' } }));
    const form = await open(read);
    await paste(form, `${MESSAGE}\n${LINK}`);
    expect(read).toHaveBeenCalledExactlyOnceWith(LINK);
    expect(value(form, 'Event link or message')).toBe(LINK);
    expect(value(form, 'Title')).toBe('Type Jam'); // the page's own name
    expect(value(form, 'Organiser')).toBe('Studio North');
    expect(value(form, 'Registration closes')).toBe('5 Apr 2027, 6 PM');
    expect(form.getByText('Filled in from your message and its link')).toBeTruthy();
    expect(form.getByText(/^Title, registration date, dates and more\./)).toBeTruthy();
  });

  it('keeps what the message said when its link cannot be read', async () => {
    const form = await open(async () => ({ ok: false }));
    await paste(form, `${MESSAGE}\n${LINK}`);
    expect(value(form, 'Title')).toBe('Type Jam 2027');
    expect(form.getByText(/Couldn’t read the link in it/)).toBeTruthy();
  });

  it('also reads one that a phone keyboard typed in, and says when it finds nothing', async () => {
    const form = await open(async () => ({ ok: false }));
    const box = form.getByLabelText('Event link or message');
    fireEvent.change(box, { target: { value: 'are you coming with us on the weekend, let me know.' } });
    await act(async () => { fireEvent.blur(box); });
    expect(form.getByText(/Couldn’t find a name, date or link in that/)).toBeTruthy();
    fireEvent.change(box, { target: { value: MESSAGE } });
    await act(async () => { fireEvent.keyDown(box, { key: 'Enter' }); });
    expect(value(form, 'Title')).toBe('Type Jam 2027');
  });
});
