// @vitest-environment jsdom
import './setup';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EventPage } from '@/components/events/EventPage';
import type { EventActions } from '@/components/events/actions-type';
import { IST } from '../fixtures';
import { harness, NOW } from './harness';

const ID = '3f1b2c4d-1111-4222-8333-444455559';

async function setup(input: Record<string, unknown> = {}, over: Partial<EventActions> = {}, props: Record<string, unknown> = {}) {
  const h = harness();
  await h.actions.createEvent(
    { timezone: IST, title: 'Framer Config Lab', registrationClose: '2027-03-14T18:00', eventStart: '2027-03-20T18:00', ...input },
    { requestId: `${ID}001` },
  );
  const events = await h.store.listEvents();
  const navigate = vi.fn();
  const actions = { ...h.actions, ...over };
  render(
    <EventPage events={events} eventId={events[0].id} userTz={IST} now={NOW} actions={actions} practice={false}
      navigate={navigate} {...props} />,
  );
  return { h, navigate, id: events[0].id };
}
const registerButton = () => screen.getByRole('button', { name: 'I’ve registered' });
const register = () => act(async () => { fireEvent.click(registerButton()); });
const row = (name: string) => screen.getByText(name, { selector: 'li b' }).closest('li')!;
const pick = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'More options' }));
  await act(async () => { fireEvent.click(screen.getByRole('menuitem', { name })); });
};

describe('the facts', () => {
  it('leads with the one date that matters, then the dates in order and the details', async () => {
    await setup();
    expect(screen.getByRole('heading', { level: 1, name: 'Framer Config Lab' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Register by Sunday 14 March' })).toBeTruthy();
    expect(screen.getByText('In 2 days at 6 PM')).toBeTruthy();
    expect(row('Registration closes').textContent).toContain('Sun 14 Mar at 6 PM');
    expect(row('Starts').textContent).toContain('Sat 20 Mar at 6 PM');
    expect(row('Registration closes').className).toContain('hot');
    expect(screen.getByText('When').nextSibling!.textContent!.replace(/\u00a0/g, ' ')).toBe('Sat 20 Mar, 6 PM');
  });

  it('gives your own time first, and the time at the event when that differs', async () => {
    await setup({ timezone: 'America/New_York', eventStart: '2027-03-20T09:00', registrationClose: null });
    const when = screen.getByText('When').nextSibling!.textContent!.replace(/\u00a0/g, ' ');
    expect(when).toBe('Sat 20 Mar, 6:30 PMSat 20 Mar, 9 AM EDT at the event');
  });

  it('leaves out what it was not given', async () => {
    await setup({ registrationClose: null, eventStart: '2027-03-20', mode: null, feeType: null });
    expect(screen.queryByText(/Registration/)).toBeNull();
    for (const name of ['Where', 'Cost', 'Results']) expect(screen.queryByText(name)).toBeNull();
    expect(screen.queryByRole('link', { name: /Open/ })).toBeNull();
  });

  it('shows where it is and what it costs', async () => {
    await setup({ mode: 'hybrid', location: 'Bengaluru', country: 'India', feeType: 'free' });
    expect(screen.getByText('Bengaluru, India, also online')).toBeTruthy();
    expect(screen.getByText('Free')).toBeTruthy();
  });

  it('opens the official page in a new tab, named for what you do there', async () => {
    await setup({ sourceUrl: 'https://example.com/lab' });
    const link = screen.getByRole('link', { name: 'Open registration' });
    expect(link.getAttribute('href')).toBe('https://example.com/lab');
    expect(link.getAttribute('target')).toBe('_blank');
  });
});

describe('your status', () => {
  const status = async (h: Awaited<ReturnType<typeof setup>>['h']) => (await h.store.listEvents())[0].status;

  it('becomes a clear state, not another button, and says so with Undo', async () => {
    const { h } = await setup();
    await register();
    expect(await status(h)).toBe('registered');
    expect(screen.queryByRole('button', { name: 'I’ve registered' })).toBeNull();
    expect(screen.getByText('You’re registered').closest('button')).toBeNull();
    expect(screen.getByText('You’re going to Framer Config Lab.')).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Undo' })); });
    expect(await status(h)).toBe('saved');
  });

  it('can be taken back later', async () => {
    const { h } = await setup({ status: 'registered' });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'I’m not registered' })); });
    expect(await status(h)).toBe('saved');
    expect(registerButton()).toBeTruthy();
  });

  it('saves Not going from the menu, and offers a way back', async () => {
    const { h } = await setup();
    await pick('Not going');
    expect(await status(h)).toBe('skipped');
    expect(screen.getByRole('heading', { name: 'You’re not going' })).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'I might go after all' })); });
    expect(await status(h)).toBe('saved');
  });

  it('reverts and says why when the change cannot be saved', async () => {
    await setup({}, { setStatus: async () => ({ ok: false, message: 'Could not save.' }) });
    await register();
    await screen.findByText('Could not save.');
    expect(registerButton()).toBeTruthy();
    expect(screen.queryByText(/You’re going to/)).toBeNull();
  });
});

describe('the states', () => {
  it('on now: says until when, opens the event, and can still be marked registered', async () => {
    await setup({ eventStart: '2027-03-12T09:00', eventEnd: '2027-03-12T18:00', registrationClose: null, sourceUrl: 'https://example.com/lab' });
    expect(screen.getByRole('heading', { name: 'On now' })).toBeTruthy();
    expect(screen.getByText('Until Fri 12 Mar at 6 PM')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open event page' })).toBeTruthy();
    expect(registerButton()).toBeTruthy();
  });

  it('on now with no end given: says it is today and when it started', async () => {
    await setup({ eventStart: '2027-03-12T09:00', registrationClose: null });
    expect(screen.getByRole('heading', { name: 'On today' })).toBeTruthy();
    expect(screen.getByText('Started at 9 AM')).toBeTruthy();
  });

  it('ended: says when, drops registering and keeps the page link', async () => {
    await setup({ eventStart: '2027-03-01', eventEnd: '2027-03-02', registrationClose: null, sourceUrl: 'https://example.com/lab' });
    expect(screen.getByRole('heading', { name: 'This ended on Tuesday 2 March' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /registered/i })).toBeNull();
    expect(screen.getByRole('link', { name: 'Open event page' })).toBeTruthy();
  });

  it('says you went to an event you attended', async () => {
    await setup({ status: 'attended', eventStart: '2027-03-01', eventEnd: '2027-03-02', registrationClose: null });
    expect(screen.getByRole('heading', { name: 'You went to this one' })).toBeTruthy();
  });

  it('says when registration closed without you', async () => {
    await setup({ registrationClose: '2027-03-01' });
    expect(screen.getByRole('heading', { name: 'Starts Saturday 20 March' })).toBeTruthy();
    expect(screen.getByText(/Registration has closed\./)).toBeTruthy();
  });

  it('asks for a date when there is none', async () => {
    await setup({ registrationClose: null, eventStart: null });
    expect(screen.getByRole('heading', { name: 'No date yet' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add a date' }));
    expect(screen.getByRole('dialog', { name: 'Edit event' })).toBeTruthy();
  });

  it('leads with the submission when that is all there is', async () => {
    await setup({ eventStart: null, registrationClose: null, submissionDeadline: '2027-03-13T08:00', sourceUrl: 'https://example.com/lab' });
    expect(screen.getByRole('heading', { name: 'Submit by Saturday 13 March' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open submission' })).toBeTruthy();
  });
});

const openMenu = () => fireEvent.click(screen.getByRole('button', { name: 'More options' }));

describe('notes', () => {
  it('are always there to write in, and offer Save only when changed', async () => {
    const { h } = await setup();
    expect(screen.queryByRole('button', { name: 'Save notes' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'Bring the portfolio' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save notes' })); });
    await screen.findByText('Notes saved.');
    expect((await h.store.listEvents())[0].notes).toBe('Bring the portfolio');
  });

  it('do not overwrite what was just changed in the Edit sheet', async () => {
    const { h } = await setup({ notes: 'old' });
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.click(dialog.getByRole('button', { name: 'More details' }));
    fireEvent.change(dialog.getByLabelText('Notes'), { target: { value: 'new from sheet' } });
    await act(async () => { fireEvent.click(dialog.getByRole('button', { name: 'Save event' })); });
    await waitFor(async () => expect((await h.store.listEvents())[0].notes).toBe('new from sheet'));
    await waitFor(() => expect((screen.getByLabelText('Notes') as HTMLTextAreaElement).value).toBe('new from sheet'));
    expect(screen.queryByRole('button', { name: 'Save notes' })).toBeNull();
  });
});

describe('the menu', () => {
  it('closes on Escape and gives focus back to its button', async () => {
    await setup({ sourceUrl: 'https://example.com/lab' });
    openMenu();
    expect(document.activeElement?.textContent?.trim()).toBe('Edit');
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    expect(document.activeElement?.textContent?.trim()).toBe('Copy link');
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'More options' }));
  });

  it('offers Google Calendar, Outlook and a file', async () => {
    await setup();
    openMenu();
    const menu = within(screen.getByRole('menu', { name: 'More options' }));
    expect(menu.getByRole('menuitem', { name: 'Google Calendar' }).getAttribute('href')).toContain('calendar.google.com');
    expect(menu.getByRole('menuitem', { name: 'Outlook' })).toBeTruthy();
    expect(menu.getByRole('menuitem', { name: 'Download a file (.ics)' })).toBeTruthy();
  });

  it('copies the link', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    await setup({ sourceUrl: 'https://example.com/lab' });
    openMenu();
    await act(async () => { fireEvent.click(screen.getByRole('menuitem', { name: 'Copy link' })); });
    expect(writeText).toHaveBeenCalledWith('https://example.com/lab');
    await screen.findByText('Link copied.');
  });

  it('deletes and goes home with an Undo waiting there', async () => {
    const { h, navigate, id } = await setup();
    openMenu();
    await act(async () => { fireEvent.click(screen.getByRole('menuitem', { name: /^Delete/ })); });
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(`/?deleted=${id}`));
    expect(await h.store.listEvents()).toHaveLength(0);
  });

  it("opens Edit with the event's values", async () => {
    await setup();
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    const dialog = screen.getByRole('dialog');
    expect((within(dialog).getByLabelText('Title') as HTMLInputElement).value).toBe('Framer Config Lab');
  });
});

describe('an event that is gone', () => {
  it('says so and links to all events', async () => {
    const h = harness();
    render(<EventPage events={[]} eventId="nope" userTz={IST} now={NOW} actions={h.actions} practice={false} navigate={vi.fn()} />);
    expect(screen.getByText('This event isn’t here')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'See all events' }).getAttribute('href')).toBe('/events');
  });
});

describe('Back', () => {
  it('sits on the page above the event and goes back in history', async () => {
    await setup();
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    Object.defineProperty(window.history, 'length', { value: 3, configurable: true });
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(back).toHaveBeenCalled();
  });

  it('goes to All events when there is nothing to go back to', async () => {
    const { navigate } = await setup();
    Object.defineProperty(window.history, 'length', { value: 1, configurable: true });
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(navigate).toHaveBeenCalledWith('/events');
  });
});
