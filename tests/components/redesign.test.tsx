// @vitest-environment jsdom
import './setup';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Library } from '@/components/events/Library';
import { LibraryMemory } from '@/components/events/LibraryMemory';
import { IST } from '../fixtures';
import { harness, NOW } from './harness';

const ID = '3f1b2c4d-1111-4222-8333-44445555999';
const events = [
  { title: 'Soon', type: 'hackathon', registrationClose: '2027-03-14', description: 'Short' },
  { title: 'Later one', type: 'conference', registrationClose: '2027-05-30' },
];

async function library(inputs: Record<string, unknown>[] = events, view?: 'calendar') {
  const h = harness();
  for (const [i, input] of inputs.entries()) {
    await h.actions.createEvent({ timezone: IST, ...input }, { requestId: `${ID}${i}` });
  }
  const list = await h.store.listEvents();
  render(<Library view={view} events={list} userTz={IST} now={NOW} actions={h.actions} warning={null} />);
  return h;
}
const wideScreen = () =>
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
afterEach(() => vi.unstubAllGlobals());

describe('grouped list', () => {
  it('puts events under how soon they are', async () => {
    await library();
    expect(screen.getByRole('heading', { name: 'This week' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Later' })).toBeTruthy();
    expect(within(screen.getByRole('list', { name: 'This week' })).getByRole('button', { name: 'Soon' })).toBeTruthy();
  });

  it('drops the groups for another sort', async () => {
    await library();
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Sort by' })).getByRole('radio', { name: 'Name' }));
    expect(screen.queryByRole('heading', { name: 'This week' })).toBeNull();
  });
});

describe('type menu', () => {
  it('filters by type with counts, and closes', async () => {
    await library();
    fireEvent.click(screen.getByRole('button', { name: 'All types' }));
    const menu = screen.getByRole('menu', { name: 'Event type' });
    expect(within(menu).getByRole('menuitemradio', { name: /All types 2/ })).toBeTruthy();
    fireEvent.click(within(menu).getByRole('menuitemradio', { name: /Hackathon 1/ }));
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Later one' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Hackathon' })).toBeTruthy();
  });

  it('closes on Escape', async () => {
    await library();
    const button = screen.getByRole('button', { name: 'All types' });
    fireEvent.click(button);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(button);
  });
});

describe('wide screen', () => {
  it('shows the first event beside the list, and follows the selection', async () => {
    wideScreen();
    await library();
    const panel = screen.getByRole('complementary', { name: 'Event details' });
    expect(within(panel).getByRole('heading', { name: 'Soon' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Later one' }));
    expect(within(screen.getByRole('complementary')).getByRole('heading', { name: 'Later one' })).toBeTruthy();
  });

  it('changes status in one tap and back again', async () => {
    wideScreen();
    const h = await library();
    const panel = screen.getByRole('complementary');
    await act(async () => { fireEvent.click(within(panel).getByRole('radio', { name: 'Registered' })); });
    const soon = async () => (await h.store.listEvents()).find((e) => e.title === 'Soon')!;
    expect((await soon()).status).toBe('registered');
    await act(async () => { fireEvent.click(within(panel).getByRole('radio', { name: 'Saved' })); });
    expect((await soon()).status).toBe('saved');
  });
});

describe('calendar', () => {
  it('shows deadlines on the month and opens one', async () => {
    await library(events, 'calendar');
    expect(screen.getByRole('heading', { name: 'March 2027' })).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: /Registration closes: Soon/ })[0]);
    expect(screen.getByRole('dialog', { name: 'Soon' })).toBeTruthy();
  });

  it('moves between months', async () => {
    await library(events, 'calendar');
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByRole('heading', { name: 'May 2027' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /Later one/ }).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    expect(screen.getByRole('heading', { name: 'March 2027' })).toBeTruthy();
  });
});

describe('calm details', () => {
  it('stops counting down once registered', async () => {
    wideScreen();
    await library([{ title: 'Done', registrationClose: '2027-03-14' }]);
    const panel = () => screen.getByRole('complementary');
    expect(within(panel()).getByRole('img', { name: /Registration closes in/ })).toBeTruthy();
    await act(async () => { fireEvent.click(within(panel()).getByRole('radio', { name: 'Registered' })); });
    expect(within(panel()).getByText("You're registered")).toBeTruthy(); // the line is replaced, not removed
    expect(within(panel()).queryByRole('img', { name: /Registration closes in/ })).toBeNull();
    expect(panel().querySelector('.tone-warning, .tone-danger')).toBeNull();
  });

  it('preselects what comes next on the calendar, not what already happened', async () => {
    wideScreen();
    await library([
      { title: 'Already on', eventStart: '2027-03-02', eventEnd: '2027-03-30' },
      { title: 'Next up', registrationClose: '2027-03-20' },
    ], 'calendar');
    expect(within(screen.getByRole('complementary')).getByRole('heading', { name: 'Next up' })).toBeTruthy();
  });
});

describe('add form', () => {
  it('asks for title, link and deadline first', async () => {
    await library();
    fireEvent(window, new Event('eventry:add'));
    const form = screen.getByRole('dialog', { name: 'Add event' });
    expect(within(form).getByLabelText('Type').closest('details')).toBeTruthy();
    for (const label of ['Title', 'Event link', 'Registration closes']) {
      expect(within(form).getByLabelText(label).closest('details')).toBeNull();
    }
  });
});

describe('review findings', () => {
  const heading = () => within(screen.getByRole('complementary')).getByRole('heading').textContent;

  it('stays on the edited event, with the panel still there', async () => {
    wideScreen();
    await library();
    fireEvent.click(screen.getByRole('button', { name: 'Later one' }));
    const edit = within(screen.getByRole('complementary')).getByRole('button', { name: 'Edit', hidden: true });
    fireEvent.click(edit);
    expect(heading()).toBe('Later one');
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Edit event' })).getByRole('button', { name: 'Cancel' }));
    expect(heading()).toBe('Later one');
  });

  it('keeps notes, filters and Undo when moving between Events and Calendar', async () => {
    wideScreen();
    const h = harness();
    await h.actions.createEvent({ timezone: IST, title: 'Keep', type: 'hackathon', registrationClose: '2027-03-14' }, { requestId: `${ID}1` });
    await h.actions.createEvent({ timezone: IST, title: 'Bin', type: 'hackathon', registrationClose: '2027-03-15' }, { requestId: `${ID}2` });
    const list = await h.store.listEvents();
    const page = (view: 'list' | 'calendar') => (
      <LibraryMemory>
        <Library key={view} view={view} events={list} userTz={IST} now={NOW} actions={h.actions} warning={null} />
      </LibraryMemory>
    );
    const { rerender } = render(page('list'));
    fireEvent.click(screen.getByRole('button', { name: 'All types' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Hackathon/ }));
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'half written' } });
    fireEvent.click(screen.getByRole('button', { name: 'Bin' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Delete Bin', hidden: true })); });
    rerender(page('calendar'));
    expect(screen.getByRole('button', { name: 'Hackathon' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
    rerender(page('list'));
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
    expect((screen.getByLabelText('Notes') as HTMLTextAreaElement).value).toBe('half written');
  });

  it('still shows the location of an online event', async () => {
    wideScreen();
    await library([{ title: 'Remote', mode: 'online', location: 'Zoom lobby', registrationClose: '2027-03-14' }]);
    expect(within(screen.getByRole('complementary')).getByText('Zoom lobby')).toBeTruthy();
  });
});

describe('status switch', () => {
  const choices = () =>
    within(within(screen.getByRole('complementary')).getByRole('group', { name: 'Your status' }))
      .getAllByRole('radio')
      .map((r) => r.closest('label')!.textContent);

  it('offers what fits an event still ahead', async () => {
    wideScreen();
    await library();
    expect(choices()).toEqual(['Saved', 'Interested', 'Registered', 'Skipped']);
    expect(screen.queryByRole('button', { name: 'Mark registered' })).toBeNull();
  });

  it('offers Attended once the event has started', async () => {
    wideScreen();
    await library([{ title: 'On now', eventStart: '2027-03-11', eventEnd: '2027-03-30' }]);
    fireEvent.click(screen.getByRole('tab', { name: 'Ongoing' }));
    expect(choices()).toEqual(['Saved', 'Registered', 'Attended', 'Skipped']);
  });

  it('stays on the event when its status takes it out of the list', async () => {
    wideScreen();
    await library();
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Status' })).getByRole('radio', { name: 'Saved' }));
    fireEvent.click(screen.getByRole('button', { name: /^Show / }));
    const panel = screen.getByRole('complementary');
    await act(async () => { fireEvent.click(within(panel).getByRole('radio', { name: 'Registered' })); });
    expect(within(screen.getByRole('complementary')).getByRole('heading').textContent).toBe('Soon');
  });
});

describe('filter sheet', () => {
  const open = () => {
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
    return screen.getByRole('dialog', { name: 'Filters' });
  };

  it('says how many events you will see', async () => {
    await library([{ title: 'Net', mode: 'online' }, { title: 'Hall', mode: 'offline' }]);
    const sheet = open();
    expect(within(sheet).getByRole('button', { name: 'Show 2 events' })).toBeTruthy();
    fireEvent.click(within(within(sheet).getByRole('group', { name: 'Mode' })).getByRole('radio', { name: 'Online' }));
    expect(within(sheet).getByRole('button', { name: 'Show 1 event' })).toBeTruthy();
    fireEvent.click(within(within(sheet).getByRole('group', { name: 'Mode' })).getByRole('radio', { name: 'Hybrid' }));
    expect(within(sheet).getByRole('button', { name: 'No events match' })).toBeTruthy();
  });

  it('asks about country and tag only when events have them', async () => {
    await library([{ title: 'Plain' }]);
    expect(within(open()).queryByRole('group', { name: 'Country' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Tag' })).toBeNull();
  });

  it('clears its own filters and keeps the type and search', async () => {
    await library();
    fireEvent.change(screen.getByLabelText('Search events'), { target: { value: 'Soon' } });
    const sheet = open();
    const clear = within(sheet).getByRole('button', { name: 'Clear all' }) as HTMLButtonElement;
    expect(clear.disabled).toBe(true);
    fireEvent.click(within(within(sheet).getByRole('group', { name: 'Cost' })).getByRole('radio', { name: 'Free' }));
    fireEvent.click(clear);
    expect((screen.getByLabelText('Search events') as HTMLInputElement).value).toBe('Soon');
    expect(within(sheet).getByRole('button', { name: 'Show 1 event' })).toBeTruthy();
  });

  it('has no sorting on the calendar', async () => {
    await library(events, 'calendar');
    expect(within(open()).queryByRole('group', { name: 'Sort by' })).toBeNull();
  });
});

describe('registered at a glance', () => {
  const inputs = [
    { title: 'Going', registrationClose: '2027-03-14', status: 'registered' },
    { title: 'Thinking', registrationClose: '2027-03-15' },
  ];

  it('marks the whole row and the deadline box, not just a word', async () => {
    wideScreen();
    await library(inputs);
    const row = (title: string) => screen.getByRole('button', { name: title }).closest('li')!;
    expect(row('Going').classList.contains('is-going')).toBe(true);
    expect(row('Going').querySelector('.due svg')).toBeTruthy();
    expect(row('Thinking').classList.contains('is-going')).toBe(false);
    const box = screen.getByRole('complementary').querySelector('.callout-date')!;
    expect(box.classList.contains('tone-done')).toBe(true);
    expect(box.querySelector('.callout-note svg')).toBeTruthy();
  });

  it('marks it on the calendar too', async () => {
    await library(inputs, 'calendar');
    expect(screen.getAllByRole('button', { name: 'Registration closes: Going (registered)' }).length).toBeGreaterThan(0);
  });
});
