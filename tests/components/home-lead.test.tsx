// @vitest-environment jsdom
import './setup';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { noteDeleted } from '@/components/events/deleted';
import { Home } from '@/components/home/Home';
import { IST } from '../fixtures';
import { harness, NOW } from './harness';

const id = (i: number) => `3f1b2c4d-1111-4222-8333-${String(i).padStart(12, '0')}`;
async function setup(inputs: Record<string, unknown>[], props: Partial<Parameters<typeof Home>[0]> = {}) {
  const h = harness();
  for (const [i, input] of inputs.entries()) await h.actions.createEvent({ timezone: IST, ...input }, { requestId: id(i + 1) });
  render(<Home events={await h.store.listEvents()} userTz={IST} now={NOW} actions={h.actions} warning={null} practice={false} {...props} />);
  return h;
}
const title = () => screen.getByRole('heading', { level: 1 }).textContent;
const lead = () => within(screen.getByRole('region', { name: 'Next up' }));
const on = { title: 'City Makers Expo', eventStart: '2027-03-11', eventEnd: '2027-03-13' };
const soon = { title: 'Framer Config Lab', registrationClose: '2027-03-14' };
const later = { title: 'Design Systems Night', registrationClose: '2027-03-20' };

describe('what leads on Home', () => {
  it('is the nearest thing left to do, with what is on now on a smaller line', async () => {
    await setup([on, soon]);
    expect(title()).toBe('Framer Config Lab');
    expect(lead().getByRole('link', { name: /On now.*City Makers Expo/ }).getAttribute('href')).toBe(`/events/${id(1)}`);
  });

  it('is what is on now when there is nothing else', async () => {
    await setup([on]);
    expect(title()).toBe('City Makers Expo');
    expect(lead().queryByRole('link', { name: /^On now/ })).toBeNull();
  });
});

describe('the keyboard after registering', () => {
  it('goes to the new title, and back again with Undo', async () => {
    await setup([soon, later]);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'I’ve registered' })); });
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Design Systems Night'));
    await act(async () => { fireEvent.click(await screen.findByRole('button', { name: 'Undo' })); });
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Framer Config Lab'));
  });

  it('is never lost when that was the last one', async () => {
    await setup([soon]);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'I’ve registered' })); });
    await waitFor(() => expect(document.activeElement?.closest('h1')).toBeTruthy());
  });
});

describe('messages', () => {
  it('names the event that was deleted, and only that one', async () => {
    noteDeleted('gone', 'Old Jam');
    await setup([soon], { deleted: 'gone' });
    expect(screen.getByText('Old Jam deleted.')).toBeTruthy();
  });

  it('opens the event that was just added', async () => {
    const h = await setup([soon]);
    await act(async () => { window.dispatchEvent(new Event('pinned:add', { cancelable: true })); });
    const sheet = within(screen.getByRole('dialog', { name: 'Add event' }));
    fireEvent.change(sheet.getByLabelText('Title'), { target: { value: 'Type Jam' } });
    fireEvent.change(sheet.getByLabelText('Registration closes'), { target: { value: '20 Mar 2027' } });
    fireEvent.blur(sheet.getByLabelText('Registration closes'));
    await act(async () => { fireEvent.click(sheet.getByRole('button', { name: 'Save event' })); });
    const added = (await h.store.listEvents()).find((e) => e.title === 'Type Jam')!;
    expect(screen.getByRole('link', { name: 'See event' }).getAttribute('href')).toBe(`/events/${added.id}`);
  });
});
