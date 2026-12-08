// @vitest-environment jsdom
import './setup';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Library } from '@/components/events/Library';
import { IST } from '../fixtures';
import { harness, NOW } from './harness';

const ID = '3f1b2c4d-1111-4222-8333-44445555666';

async function setup(inputs: Record<string, unknown>[] = []) {
  const h = harness();
  for (const [i, input] of inputs.entries()) {
    await h.actions.createEvent({ timezone: IST, ...input }, { requestId: `${ID}${i}` });
  }
  render(<Library events={await h.store.listEvents()} userTz={IST} now={NOW} actions={h.actions} warning={null} />);
  return h;
}
const dialog = (name: RegExp) => screen.getByRole('dialog', { name });
const type = (label: string, value: string, scope = dialog(/event/i)) =>
  fireEvent.change(within(scope).getByLabelText(label), { target: { value } });

describe('empty library', () => {
  it('starts a new event from a pasted link', async () => {
    await setup();
    expect(screen.getByText('Your library is empty. Paste a link to start.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Event link'), { target: { value: 'https://a.com/e' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    const link = within(dialog(/Add event/)).getByLabelText('Event link') as HTMLInputElement;
    expect(link.value).toBe('https://a.com/e');
  });
});

describe('adding', () => {
  it('saves an event and says when reminders will arrive', async () => {
    const h = await setup();
    fireEvent.keyDown(window, { key: 'n' });
    expect(within(dialog(/Add event/)).getByText('Add a deadline to get reminders.')).toBeTruthy();
    type('Title', 'Build Weekend');
    type('Registration closes', '2027-03-20');
    fireEvent.click(within(dialog(/Add event/)).getByRole('button', { name: 'Save event' }));
    await screen.findByText('Saved. Reminders set for Mar 17 and Mar 19.');
    expect(screen.getByRole('button', { name: 'Build Weekend' })).toBeTruthy();
    expect(await h.store.listEvents()).toHaveLength(1);
  });

  it('keeps what was typed and shows the problem', async () => {
    await setup();
    fireEvent.keyDown(window, { key: 'n' });
    type('Title', 'Keep me');
    type('Event link', 'not a link');
    fireEvent.click(within(dialog(/Add event/)).getByRole('button', { name: 'Save event' }));
    await screen.findByText("That doesn't look like a link.");
    expect((within(dialog(/Add event/)).getByLabelText('Title') as HTMLInputElement).value).toBe('Keep me');
  });

  it('warns about a saved link and can save anyway', async () => {
    const h = await setup([{ title: 'First', sourceUrl: 'https://a.com/e' }]);
    fireEvent.keyDown(window, { key: 'n' });
    type('Title', 'Second');
    type('Event link', 'https://a.com/e');
    fireEvent.click(within(dialog(/Add event/)).getByRole('button', { name: 'Save event' }));
    await screen.findByText('You already saved this link.');
    fireEvent.click(screen.getByRole('button', { name: 'Save anyway' }));
    await waitFor(async () => expect(await h.store.listEvents()).toHaveLength(2));
  });
});

describe('browsing', () => {
  const events = [
    { title: 'Soon', registrationClose: '2027-03-14' },
    { title: 'Later', registrationClose: '2027-04-30', type: 'hackathon' },
    { title: 'Gone', eventStart: '2027-01-01' },
  ];

  it('splits events into tabs', async () => {
    await setup(events);
    expect(screen.queryByRole('button', { name: 'Gone' })).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: /^Past/ }));
    expect(screen.getByRole('button', { name: 'Gone' })).toBeTruthy();
  });

  it('searches, then clears filters that match nothing', async () => {
    await setup(events);
    fireEvent.change(screen.getByLabelText('Search events'), { target: { value: 'zzz' } });
    expect(screen.getByRole('heading', { name: 'No matches for “zzz”' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getAllByRole('button', { name: 'Later' }).length).toBeGreaterThan(0);
  });

  it('opens the form with N and focuses search with /, but not while typing', async () => {
    await setup(events);
    const user = userEvent.setup();
    await user.keyboard('/');
    const search = screen.getByLabelText('Search events') as HTMLInputElement;
    expect(document.activeElement).toBe(search);
    await user.keyboard('n/');
    expect(search.value).toBe('n/');
    expect(screen.queryByRole('dialog')).toBeNull();
    search.blur();
    await user.keyboard('n');
    expect(dialog(/Add event/)).toBeTruthy();
  });

  it('deletes with Undo', async () => {
    const h = await setup([{ title: 'Later', registrationClose: '2027-04-30' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Later' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete Later' }));
    await screen.findByText('Event deleted.');
    expect(screen.queryByRole('button', { name: 'Later' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await screen.findByRole('button', { name: 'Later' });
    expect(await h.store.listEvents()).toHaveLength(1);
  });
});

describe('details', () => {
  const full = {
    title: 'Full', sourceUrl: 'https://a.com/e', organizer: 'Studio North', location: 'Chennai', mode: 'offline',
    feeType: 'paid', feeAmount: 499, currency: 'INR', description: 'About it', registrationOpen: '2027-03-01',
    registrationClose: '2027-03-30', eventStart: '2027-04-05', tags: ['ux'], notes: 'bring laptop',
  };

  async function openDetail() {
    const h = await setup([full]);
    fireEvent.click(screen.getByRole('button', { name: 'Full' }));
    return { h, panel: dialog(/Full/) };
  }

  it('shows everything saved, the timeline and the reminders', async () => {
    const { panel } = await openDetail();
    for (const text of ['Studio North', 'Chennai', '₹499', 'About it']) {
      expect(within(panel).getAllByText(new RegExp(text)).length).toBeGreaterThan(0);
    }
    fireEvent.click(within(panel).getByRole('tab', { name: 'Timeline' })); // it has notes, so it opens on those
    const steps = within(within(panel).getByRole('list', { name: 'Timeline' })).getAllByRole('listitem');
    expect(steps.map((s) => s.querySelector('strong')!.textContent)).toEqual([
      'Registration opens', 'Registration closes', 'Event starts',
    ]);
    expect(steps[0].className).toContain('done');
    fireEvent.click(within(panel).getByRole('tab', { name: 'Reminders' }));
    await within(panel).findByText(/Mar 27/);
  });

  it('switches a reminder off and saves notes without losing other fields', async () => {
    const { h, panel } = await openDetail();
    fireEvent.click(within(panel).getByRole('tab', { name: 'Reminders' }));
    fireEvent.click(within(panel).getByRole('checkbox', { name: 'Registration reminders' }));
    await waitFor(async () => expect((await h.store.listEvents())[0].disabledReminders).toEqual(['registration']));
    fireEvent.click(within(panel).getByRole('tab', { name: 'Notes' }));
    type('Your notes', 'new note', panel);
    fireEvent.click(within(panel).getByRole('button', { name: 'Save notes' }));
    await waitFor(async () =>
      expect((await h.store.listEvents())[0]).toMatchObject({
        notes: 'new note', tags: ['ux'], organizer: 'Studio North', feeAmount: 499, disabledReminders: ['registration'],
      }),
    );
  });
});
