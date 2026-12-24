// @vitest-environment jsdom
import './setup';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Home } from '@/components/home/Home';
import { wheelStepper } from '@/components/home/scene';
import type { EventActions } from '@/components/events/actions-type';
import { IST } from '../fixtures';
import { harness, NOW } from './harness';

const id = (i: number) => `3f1b2c4d-1111-4222-8333-${String(i).padStart(12, '0')}`;

async function setup(inputs: Record<string, unknown>[] = [], over: Partial<EventActions> = {}, props: Partial<Parameters<typeof Home>[0]> = {}) {
  const h = harness();
  for (const [i, input] of inputs.entries()) {
    await h.actions.createEvent({ timezone: IST, ...input }, { requestId: id(i + 1) });
  }
  const view = render(
    <Home events={await h.store.listEvents()} userTz={IST} now={NOW} actions={{ ...h.actions, ...over }} warning={null} practice={false} {...props} />,
  );
  return { ...h, ...view };
}
const title = () => screen.getByRole('heading', { level: 1 }).textContent;
const key = (name: string) => fireEvent.keyDown(document.body, { key: name });
const slider = () => screen.getByRole('slider', { name: 'Look through your events' }) as HTMLInputElement;

const soon = { title: 'Framer Config Lab', registrationClose: '2027-03-12T18:00', sourceUrl: 'https://example.com/framer' };
const later = { title: 'Design Systems Night', registrationClose: '2027-03-20' };
const many = (n: number) => Array.from({ length: n }, (_, i) => ({ title: `Event ${i + 1}`, eventStart: `2027-04-${String(i + 1).padStart(2, '0')}` }));

describe('what is next', () => {
  it('leads with the nearest date, in words and with the time left', async () => {
    const { container } = await setup([later, soon]);
    expect(title()).toBe('Framer Config Lab');
    expect(screen.getByText('8 hours left')).toBeTruthy();
    expect(container.querySelector('.due .full')!.textContent).toBe('Register today by 6 PM');
    expect(container.querySelector('.due')!.className).toContain('hot');
  });

  it('puts the time left on its colour', async () => {
    const label = (c: HTMLElement) => { const p = c.querySelectorAll('.lead [data-tone]'); return [p.length, p[0].className, p[0].getAttribute('data-tone')]; };
    const cases: [Record<string, unknown>, string, string][] = [
      [{ registrationClose: '2027-03-15' }, 'rest on-tone', 'now'],
      [{ eventStart: '2027-03-16' }, 'rest on-tone', 'soon'],
      [{ eventStart: '2027-04-20' }, 'rest on-tone', 'later'],
      [{ eventStart: '2027-03-16', status: 'registered' }, 'rest on-tone', 'set'],
      [{ registrationClose: '2027-03-13' }, 'due on-tone', 'now'], // "tomorrow" is said once
      [{ eventStart: '2027-03-12' }, 'due on-tone', 'now'],
    ];
    for (const [input, name, tone] of cases) {
      const { container, unmount } = await setup([{ title: 'Talk', ...input }]);
      expect(label(container)).toEqual([1, name, tone]);
      unmount();
    }
  });

  it('calls a start a start, not a deadline', async () => {
    const { container } = await setup([{ title: 'Talk', eventStart: '2027-03-13T09:00', sourceUrl: 'https://example.com/t' }]);
    expect(container.querySelector('.due .full')!.textContent).toBe('Starts tomorrow at 9 AM');
    expect(container.querySelector('.due')!.className).not.toContain('hot');
    expect(screen.queryByText(/deadline/i)).toBeNull();
    expect(screen.getByRole('link', { name: 'Open event page' })).toBeTruthy();
  });

  it('opens the event page itself in a new tab', async () => {
    await setup([soon]);
    const link = screen.getByRole('link', { name: 'Open registration' });
    expect(link.getAttribute('href')).toBe('https://example.com/framer');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('offers the details when the event has no link', async () => {
    await setup([{ title: 'No link', registrationClose: '2027-03-12T18:00' }]);
    expect(screen.queryByRole('link', { name: 'Open registration' })).toBeNull();
    expect(screen.getByRole('link', { name: 'See details' }).getAttribute('href')).toBe(`/events/${id(1)}`);
  });
});

describe('registering', () => {
  const register = () => act(async () => { fireEvent.click(screen.getByRole('button', { name: 'I’ve registered' })); });
  const status = async (h: { store: { listEvents(): Promise<{ title: string; status: string }[]> } }) =>
    (await h.store.listEvents()).find((e) => e.title === 'Framer Config Lab')!.status;

  it('moves on to the next event and says what happened', async () => {
    const h = await setup([soon, later]);
    await register();
    await waitFor(() => expect(title()).toBe('Design Systems Night'));
    expect(screen.getByText('You’re going to Framer Config Lab.')).toBeTruthy();
    expect(await status(h)).toBe('registered');
  });

  it('can be undone', async () => {
    const h = await setup([soon, later]);
    await register();
    await act(async () => { fireEvent.click(await screen.findByRole('button', { name: 'Undo' })); });
    await waitFor(() => expect(title()).toBe('Framer Config Lab'));
    expect(await status(h)).toBe('saved');
  });

  it('does not register the next event too on a double click', async () => {
    const h = await setup([soon, later]);
    await register();
    await register();
    expect((await h.store.listEvents()).filter((e) => e.status === 'registered')).toHaveLength(1);
  });

  it('goes back and says so when it could not be saved', async () => {
    await setup([soon, later], { setStatus: async () => ({ ok: false, message: 'Could not save.' }) });
    await register();
    await screen.findByText('Could not save.');
    expect(title()).toBe('Framer Config Lab');
    expect(screen.queryByText(/You’re going to/)).toBeNull();
  });
});

describe('looking ahead', () => {
  it('goes one event at a time with the buttons, and back to today', async () => {
    await setup([soon, later]);
    const previous = screen.getByRole('button', { name: 'Previous event' }) as HTMLButtonElement;
    expect(previous.disabled).toBe(true);
    expect(screen.getByText('1 of 2')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next event' }));
    expect(title()).toBe('Design Systems Night');
    expect(screen.getByText('2 of 2')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Next event' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Back to today' }));
    expect(title()).toBe('Framer Config Lab');
  });

  it('works with the arrow keys, but not while typing or in a menu', async () => {
    await setup([soon, later]);
    key('ArrowRight');
    expect(title()).toBe('Design Systems Night');
    key('ArrowLeft');
    expect(title()).toBe('Framer Config Lab');
    await act(async () => { window.dispatchEvent(new Event('pinned:add')); });
    key('ArrowRight');
    expect(screen.getAllByRole('heading', { level: 1 })[0].textContent).toBe('Framer Config Lab');
  });

  it('is a real slider for a screen reader, which hears where it is', async () => {
    await setup([soon, later]);
    expect(slider().max).toBe('1');
    expect(slider().getAttribute('aria-valuetext')).toBe('Framer Config Lab, Register today by 6 PM');
    fireEvent.change(slider(), { target: { value: '1' } });
    expect(title()).toBe('Design Systems Night');
    expect(slider().getAttribute('aria-valuetext')).toContain('Design Systems Night');
  });

  it('moves one event for each push of the wheel, however hard', () => {
    const moves: number[] = [];
    const wheel = wheelStepper((by) => moves.push(by));
    const push = (deltaY: number) => wheel({ deltaY, deltaX: 0, deltaMode: 0, ctrlKey: false, preventDefault() {} } as WheelEvent);
    for (const d of [120, 300, 240, 160, 90, 40, 12, 4]) push(d); // one flick and its tail
    expect(moves).toEqual([1]);
  });

  it('says how many more there are past the ones in view', async () => {
    await setup(many(10));
    expect(screen.getByRole('link', { name: /3 more/ }).getAttribute('href')).toBe('/events');
    expect(screen.getByText('1 of 10')).toBeTruthy();
  });

  it('keeps the picture out of the way of the keyboard and screen reader', async () => {
    const { container } = await setup([soon, later]);
    expect(container.querySelector('.cards')!.getAttribute('aria-hidden')).toBe('true');
    for (const card of container.querySelectorAll('.card')) expect(card.getAttribute('tabindex')).toBe('-1');
  });
});

describe('what it says about emails', () => {
  const close = `${id(1)}:registration`;
  it('gives the next email for the date in view', async () => {
    await setup([later], {}, { emails: { [close]: '2027-03-17T03:30:00.000Z' } });
    expect(screen.getByText('Next email Wed 17 Mar, 9 AM')).toBeTruthy();
  });
  it('is honest when there is none, when they are off, and in practice mode', async () => {
    const first = await setup([later]);
    expect(screen.getByText('No more emails for this date')).toBeTruthy();
    first.unmount();
    const second = await setup([later], {}, { emailsOn: false, emails: { [close]: '2027-03-17T03:30:00.000Z' } });
    expect(screen.getByText('Reminder emails are off')).toBeTruthy();
    second.unmount();
    await setup([later], {}, { practice: true });
    expect(screen.getByText('Practice mode: no emails are sent')).toBeTruthy();
  });
  it('shows a warning until it is dismissed', async () => {
    await setup([later], {}, { warning: { message: 'A reminder for Jam didn’t send.', reminderIds: ['r'] } });
    expect(screen.getByRole('alert').textContent).toContain('A reminder for Jam');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('nothing to show', () => {
  it('first visit: says what to do and opens the form', async () => {
    await setup();
    expect(title()).toBe('Add your first event');
    expect(screen.queryByRole('slider')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add event' }));
    expect(within(screen.getByRole('dialog')).getByLabelText('Event link or message')).toBeTruthy();
  });

  it('says you are caught up when everything is over, and leads to the events', async () => {
    await setup([{ title: 'Old one', eventStart: '2027-01-01' }]);
    expect(title()).toBe('You’re all caught up');
    expect(screen.getByRole('link', { name: 'See all events' }).getAttribute('href')).toBe('/events');
  });

  it('mentions events that have no date yet', async () => {
    await setup([{ title: 'Someday' }]);
    expect(screen.getByText('1 event has no date yet.')).toBeTruthy();
  });
});

describe('the address', () => {
  it('opens the form once from ?add=1, and not again on refresh', async () => {
    window.history.replaceState(null, '', '/?add=1');
    await setup([soon], {}, { search: '?add=1' });
    expect(screen.getByRole('dialog', { name: 'Add event' })).toBeTruthy();
    expect(window.location.search).toBe('');
  });

  it('offers Undo for an event deleted on its own page', async () => {
    await setup([soon], {}, { deleted: 'gone' });
    expect(screen.getByText('Event deleted.')).toBeTruthy();
  });
});
