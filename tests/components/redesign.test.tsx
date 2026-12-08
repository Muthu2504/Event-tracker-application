import { feeLabel } from '@/components/events/labels';
// @vitest-environment jsdom
import './setup';
import { act, cleanup, fireEvent, render, screen, within , waitFor } from '@testing-library/react';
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
    await act(async () => { fireEvent.click(within(panel).getByRole('button', { name: 'Mark registered' })); });
    const soon = async () => (await h.store.listEvents()).find((e) => e.title === 'Soon')!;
    expect((await soon()).status).toBe('registered');
    await act(async () => { fireEvent.click(within(panel).getByRole('button', { name: 'Undo registration' })); });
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
    await act(async () => { fireEvent.click(within(panel()).getByRole('button', { name: 'Mark registered' })); });
    expect(within(panel()).getByText('Registered')).toBeTruthy();
    expect(within(panel()).queryByRole('img', { name: /Registration closes in/ })).toBeNull();
    expect(panel().querySelector('.tone-warning, .tone-danger')).toBeNull();
  });

});

describe('add form', () => {
  it('asks for title, link and deadline first', async () => {
    await library();
    fireEvent(window, new Event('eventry:add'));
    const form = screen.getByRole('dialog', { name: 'Add event' });
    expect(within(form).getByRole('group', { name: 'Type', hidden: true }).closest('details')).toBeTruthy();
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
    fireEvent.click(screen.getByRole('tab', { name: 'Notes', hidden: true }));
    fireEvent.change(screen.getByLabelText('Your notes'), { target: { value: 'half written' } });
    fireEvent.click(screen.getByRole('button', { name: 'Bin' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Delete Bin', hidden: true })); });
    rerender(page('calendar'));
    expect(screen.getByRole('button', { name: 'Hackathon' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
    rerender(page('list'));
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
    expect((screen.getByLabelText('Your notes') as HTMLTextAreaElement).value).toBe('half written');
  });

  it('still shows the location of an online event', async () => {
    wideScreen();
    await library([{ title: 'Remote', mode: 'online', location: 'Zoom lobby', registrationClose: '2027-03-14' }]);
    expect(within(screen.getByRole('complementary')).getByText(/Online · Zoom lobby/)).toBeTruthy();
  });
});

describe('status in the details', () => {
  const panel = () => screen.getByRole('complementary');
  const press = (name: string) =>
    act(async () => { fireEvent.click(within(panel()).getByRole('button', { name, hidden: true })); });

  it('says registered once, with what is still to do', async () => {
    wideScreen();
    await library([{ title: 'Going', status: 'registered', registrationClose: '2027-03-14', submissionDeadline: '2027-03-20' }]);
    expect(within(panel()).getAllByText(/^Registered$/)).toHaveLength(1);
    expect(within(panel()).queryByRole('group', { name: 'Your status' })).toBeNull();
    expect(within(panel()).getByText('Submission due Mar 20, 2027')).toBeTruthy();
    expect(within(panel()).queryByRole('button', { name: 'Mark registered' })).toBeNull();
  });

  it('keeps the other statuses in the more menu', async () => {
    wideScreen();
    const h = await library();
    const status = async () => (await h.store.listEvents()).find((e) => e.title === 'Soon')!.status;
    expect(within(panel()).queryByRole('button', { name: 'Mark attended', hidden: true })).toBeNull();
    await press('Mark interested');
    expect(await status()).toBe('interested');
    await press('Skip this event');
    expect(await status()).toBe('skipped');
    expect(within(panel()).getByText('Skipped')).toBeTruthy();
    await press('Back to saved');
    expect(await status()).toBe('saved');
  });

  it('offers Attended once the event has started', async () => {
    wideScreen();
    await library([{ title: 'On now', eventStart: '2027-03-11', eventEnd: '2027-03-30' }]);
    fireEvent.click(screen.getByRole('tab', { name: /^Ongoing/ }));
    await press('Mark attended');
    expect(within(panel()).getByText('Attended')).toBeTruthy();
  });

  it('stays on the event when its status takes it out of the list', async () => {
    wideScreen();
    await library();
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Status' })).getByRole('checkbox', { name: 'Saved' }));
    fireEvent.click(screen.getByRole('button', { name: /^Show / }));
    await press('Mark registered');
    expect(within(panel()).getByRole('heading').textContent).toBe('Soon');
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
    fireEvent.click(within(within(sheet).getByRole('group', { name: 'Mode' })).getByRole('checkbox', { name: 'Online' }));
    expect(within(sheet).getByRole('button', { name: 'Show 1 event' })).toBeTruthy();
    fireEvent.click(within(within(sheet).getByRole('group', { name: 'Mode' })).getByRole('checkbox', { name: 'Hybrid' }));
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
    fireEvent.click(within(within(sheet).getByRole('group', { name: 'Cost' })).getByRole('checkbox', { name: 'Free' }));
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

  it('names it on the row, and turns the details box into the status', async () => {
    wideScreen();
    await library(inputs);
    const row = (title: string) => screen.getByRole('button', { name: title }).closest('li')!;
    expect(row('Going').querySelector('.due')!.textContent).toBe('Registered');
    expect(row('Thinking').querySelector('.due')).toBeNull();
    const box = screen.getByRole('complementary').querySelector('.callout-date')!;
    expect(box.className).toBe('callout-date tone-done'); // the box is the status
    expect(box.querySelector('b svg')).toBeTruthy();
  });

  it('marks it on the calendar too', async () => {
    await library(inputs, 'calendar');
    expect(screen.getAllByRole('button', { name: 'Registration closes: Going (registered)' }).length).toBeGreaterThan(0);
  });
});

describe('button weight', () => {
  const panel = () => screen.getByRole('complementary');
  const official = () => within(panel()).getByRole('link', { name: /Official page/ });

  it('gives one main button: register first, the official page once registered', async () => {
    wideScreen();
    await library([{ title: 'A', sourceUrl: 'https://example.com', registrationClose: '2027-03-14' }]);
    expect(official().className).toContain('secondary');
    await act(async () => { fireEvent.click(within(panel()).getByRole('button', { name: 'Mark registered' })); });
    expect(official().className).toContain('primary');
    const undo = within(panel()).getByRole('button', { name: 'Undo registration' });
    expect(undo.className).toBe('link quiet'); // a small correction, not a second button
    expect(undo.closest('.callout-date')).toBeTruthy();
  });
});

describe('say it once', () => {
  const panel = () => screen.getByRole('complementary');

  it('leaves the date to the date tile when the deadline is far off', async () => {
    await library([{ title: 'Far', registrationClose: '2027-04-20' }]);
    expect(screen.getByRole('button', { name: 'Far' }).closest('li')!.querySelector('.item-due')!.textContent).toBe('');
  });

  it('puts mode and country in one line, and the timezone only when it differs', async () => {
    wideScreen();
    await library([{ title: 'A', mode: 'offline', location: 'Chennai', country: 'India', registrationClose: '2027-03-14' }]);
    expect(within(panel()).getByText(/Chennai, India/)).toBeTruthy();
    for (const label of ['Mode', 'Country', 'Timezone']) expect(within(panel()).queryByText(label)).toBeNull();
  });

  it('lists when, where and the fee together under the title', async () => {
    wideScreen();
    await library([{
      title: 'A', type: 'hackathon', organizer: 'Civic Lab', mode: 'offline', location: 'Chennai', country: 'India',
      eventStart: '2027-04-05', eventEnd: '2027-04-06', feeType: 'paid', feeAmount: 499, currency: 'INR',
      registrationClose: '2027-03-14',
    }]);
    const facts = panel().querySelector('.facts')!;
    expect([...facts.querySelectorAll('dd')].map((d) => d.textContent))
      .toEqual(['Mon, Apr 5 – Tue, Apr 6', 'Chennai, India', '₹499 entry']);
    expect([...facts.querySelectorAll('dt')].map((d) => d.textContent)).toEqual(['When', 'Where', 'Fee']);
    expect(facts.querySelectorAll('dt svg')).toHaveLength(3);
    // Before the status box, and the place is no longer repeated under the title.
    expect(facts.compareDocumentPosition(panel().querySelector('.callout-date')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(panel()).getByText('Hackathon by Civic Lab')).toBeTruthy();
  });

  it('says free entry, and keeps an unknown currency as typed', async () => {
    wideScreen();
    await library([{ title: 'A', feeType: 'free', registrationClose: '2027-03-14' }]);
    expect(within(panel()).getByText('Free entry')).toBeTruthy();
    expect(feeLabel({ feeType: 'paid', feeAmount: 20, currency: 'euros' } as never)).toBe('euros 20 entry');
  });

  it('does not pop up what the status box already says', async () => {
    wideScreen();
    await library();
    await act(async () => { fireEvent.click(within(panel()).getByRole('button', { name: 'Mark registered' })); });
    expect(screen.queryByText(/stop the deadline reminders/)).toBeNull();
  });

  it('titles the calendar with the month only', async () => {
    await library(events, 'calendar');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('March 2027');
    expect(screen.queryByRole('heading', { name: 'Calendar' })).toBeNull();
  });
});

describe('detail sections', () => {
  const wide = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('min-width'), addEventListener() {}, removeEventListener() {} }));
  const panel = () => screen.getByRole('complementary');
  const tab = (name: string) => within(panel()).getByRole('tab', { name });

  it('shows one section at a time, as tabs', async () => {
    wide();
    await library();
    expect(tab('Timeline').getAttribute('aria-selected')).toBe('true');
    expect(within(panel()).queryByLabelText('Your notes')).toBeNull();
    fireEvent.click(tab('Notes'));
    expect(within(panel()).getByRole('tabpanel', { name: 'Notes' })).toBeTruthy();
    expect(within(panel()).getByLabelText('Your notes')).toBeTruthy();
    expect(within(panel()).queryByRole('list', { name: 'Timeline' })).toBeNull();
  });

  it('moves between tabs with the arrow keys', async () => {
    wide();
    await library();
    fireEvent.keyDown(tab('Timeline'), { key: 'ArrowRight' });
    expect(tab('Reminders').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tab('Reminders'));
    fireEvent.keyDown(tab('Reminders'), { key: 'ArrowLeft' });
    expect(tab('Timeline').getAttribute('aria-selected')).toBe('true');
  });

  it('opens on the notes when there are some', async () => {
    wide();
    await library([{ title: 'A', notes: 'bring a laptop' }]);
    expect(tab('Notes').getAttribute('aria-selected')).toBe('true');
  });

  it('offers Save only once something changed', async () => {
    wide();
    await library();
    fireEvent.click(tab('Notes'));
    expect(within(panel()).queryByRole('button', { name: 'Save notes' })).toBeNull();
    fireEvent.change(within(panel()).getByLabelText('Your notes'), { target: { value: 'hello' } });
    expect(within(panel()).getByRole('button', { name: 'Save notes' })).toBeTruthy();
  });

  it('brings the section you pick smoothly into view', async () => {
    wide();
    await library();
    const scroll = vi.fn();
    panel().querySelector<HTMLElement>('.sections')!.scrollIntoView = scroll;
    fireEvent.click(tab('Reminders'));
    await waitFor(() => expect(scroll).toHaveBeenCalledWith({ block: 'nearest', behavior: 'smooth' }));
  });
});

describe('tab counts', () => {
  const tab = (name: RegExp) => screen.getByRole('tab', { name });
  it('says how many events each tab holds, following the filters', async () => {
    await library([
      { title: 'Next', type: 'hackathon', registrationClose: '2027-03-14' },
      { title: 'Also', type: 'conference', registrationClose: '2027-03-20' },
      { title: 'Gone', type: 'hackathon', eventStart: '2027-01-05' },
    ]);
    expect(tab(/^Upcoming 2$/).querySelector('.tab-count')!.textContent).toBe('2');
    expect(tab(/^Ongoing 0$/)).toBeTruthy();
    expect(tab(/^Past 1$/)).toBeTruthy();
    expect(tab(/^All 3$/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'All types' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Hackathon/ }));
    expect(tab(/^Upcoming 1$/)).toBeTruthy();
    expect(tab(/^All 2$/)).toBeTruthy();
  });
});

describe('calm filters', () => {
  const open = () => {
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
    return screen.getByRole('dialog', { name: 'Filters' });
  };

  it('highlights only what you chose, and a second tap lets go', async () => {
    await library([{ title: 'Net', mode: 'online' }, { title: 'Hall', mode: 'offline' }]);
    const sheet = open();
    expect(within(sheet).queryByText('Any')).toBeNull();
    expect(within(sheet).queryAllByRole('checkbox', { checked: true })).toHaveLength(0);
    const online = within(sheet).getByRole('checkbox', { name: 'Online' });
    fireEvent.click(online);
    expect(within(sheet).getByRole('button', { name: 'Show 1 event' })).toBeTruthy();
    fireEvent.click(online);
    expect(within(sheet).getByRole('button', { name: 'Show 2 events' })).toBeTruthy();
  });

  it('keeps the date range to two short fields', async () => {
    await library();
    const range = within(open()).getByRole('group', { name: 'Event starts' });
    expect(within(range).getByRole('textbox', { name: 'From' }).getAttribute('placeholder')).toBe('From');
    expect(within(range).getByRole('textbox', { name: 'To' }).getAttribute('placeholder')).toBe('To');
  });
});

describe('where you are in the timeline', () => {
  const panel = () => screen.getByRole('complementary');
  const steps = () => within(within(panel()).getByRole('list', { name: 'Timeline' })).getAllByRole('listitem');

  it('marks what has passed and what comes next, with how far off it is', async () => {
    wideScreen();
    await library([{ title: 'A', registrationOpen: '2027-03-01', registrationClose: '2027-03-14', eventStart: '2027-03-30' }]);
    expect(steps().map((li) => li.className)).toEqual(['done', 'next', '']);
    expect(steps()[1].getAttribute('aria-current')).toBe('step');
    expect(steps()[1].textContent).toContain('In 2 days');
    expect(steps()[2].textContent).not.toMatch(/In d+ days/);
  });

  it('does not call registering your next step once you are registered', async () => {
    wideScreen();
    await library([{ title: 'A', status: 'registered', registrationClose: '2027-03-14', eventStart: '2027-03-30' }]);
    expect(steps().map((li) => li.className)).toEqual(['', 'next']);
  });

  it('says Today and Tomorrow in words', async () => {
    wideScreen();
    await library([{ title: 'A', registrationClose: '2027-03-12' }]);
    expect(steps()[0].textContent).toContain('Today');
    cleanup();
    await library([{ title: 'B', registrationClose: '2027-03-13' }]);
    expect(steps()[0].textContent).toContain('Tomorrow');
  });

  it('words the registered box as news, not as a fault', async () => {
    wideScreen();
    await library([{ title: 'A', status: 'registered', registrationClose: '2027-03-14' }]);
    expect(within(panel()).getByText('No more registration reminders')).toBeTruthy();
  });
});

describe('place and passed steps', () => {
  const panel = () => screen.getByRole('complementary');

  it('opens a venue in maps, in a new tab', async () => {
    wideScreen();
    await library([{ title: 'A', mode: 'offline', location: 'Anna Centenary Library', country: 'India', registrationClose: '2027-03-14' }]);
    const link = within(panel()).getByRole('link', { name: /Anna Centenary Library, India/ });
    expect(link.getAttribute('href'))
      .toBe('https://www.google.com/maps/search/?api=1&query=Anna%20Centenary%20Library%2C%20India');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link.getAttribute('data-tip')).toBe('Open in Google Maps');
  });

  it('does not send an online event to a map', async () => {
    wideScreen();
    await library([{ title: 'A', mode: 'online', location: 'Zoom', registrationClose: '2027-03-14' }]);
    expect(within(panel()).queryByRole('link', { name: /Zoom/ })).toBeNull();
  });

  it('shows a passed step with its dot alone, no stray tick', async () => {
    wideScreen();
    await library([{ title: 'A', registrationOpen: '2027-03-01', registrationClose: '2027-03-14' }]);
    const [passed] = within(within(panel()).getByRole('list', { name: 'Timeline' })).getAllByRole('listitem');
    expect(passed.querySelector('svg')).toBeNull();
    expect(passed.querySelector('.sr-only')!.textContent).toBe(', passed');
  });
});

describe('official page without a link', () => {
  const panel = () => screen.getByRole('complementary');

  it('keeps the button in view, switched off, with the way to fix it', async () => {
    wideScreen();
    await library([{ title: 'No link', registrationClose: '2027-03-14' }]);
    const official = within(panel()).getByRole('button', { name: 'Official page' });
    expect(official.getAttribute('aria-disabled')).toBe('true');
    expect(within(panel()).getByText(/No link yet/)).toBeTruthy();
    fireEvent.click(official);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(within(panel()).getByRole('button', { name: 'Add link' }));
    expect(screen.getByRole('dialog', { name: 'Edit event' })).toBeTruthy();
  });
});

describe('tab order', () => {
  it('puts All first and still opens on Upcoming', async () => {
    await library();
    const tabs = within(screen.getByRole('tablist', { name: 'When' })).getAllByRole('tab');
    expect(tabs.map((t) => t.textContent!.split(' ')[0])).toEqual(['All', 'Upcoming', 'Ongoing', 'Past']);
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');
  });
});

describe('nothing found', () => {
  const search = (value: string) => fireEvent.change(screen.getByLabelText('Search events'), { target: { value } });
  const panel = () => screen.queryByRole('complementary');

  it('puts the details away, and brings them back when you clear', async () => {
    wideScreen();
    await library();
    fireEvent.click(screen.getByRole('button', { name: 'Later one' }));
    search('qwerty');
    expect(panel()).toBeNull();
    expect(screen.getByRole('heading', { name: 'No matches for “qwerty”' })).toBeTruthy();
    expect(document.querySelector('.empty svg')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(panel()).toBeTruthy();
  });

  it('moves the details to an event that is still in the results', async () => {
    wideScreen();
    await library();
    fireEvent.click(screen.getByRole('button', { name: 'Later one' }));
    search('Soon');
    expect(within(panel()!).getByRole('heading').textContent).toBe('Soon');
  });

  it('names filters, not a word, when only filters hide everything', async () => {
    wideScreen();
    await library();
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hybrid' }));
    fireEvent.click(screen.getByRole('button', { name: 'No events match' }));
    expect(screen.getByRole('heading', { name: 'No events match your filters' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeTruthy();
    expect(panel()).toBeNull();
  });
});

describe('matches on another tab', () => {
  it('says they are there and takes you to them, instead of blaming the spelling', async () => {
    await library([{ title: 'Old jam', eventStart: '2027-01-05' }, { title: 'Next', registrationClose: '2027-03-14' }]);
    fireEvent.change(screen.getByLabelText('Search events'), { target: { value: 'jam' } });
    expect(screen.queryByText(/Check the spelling/)).toBeNull();
    expect(screen.getByText('There is 1 match on the All tab.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show in All' }));
    expect(screen.getByRole('button', { name: 'Old jam' })).toBeTruthy();
  });
});

describe('calendar by day', () => {
  // NOW is Friday 12 March 2027.
  const busy = [
    { title: 'Alpha', registrationClose: '2027-03-15' },
    { title: 'Bravo', registrationClose: '2027-03-15' },
    { title: 'Charlie', eventStart: '2027-03-15' },
    { title: 'Delta', eventStart: '2027-03-15', status: 'registered' },
    { title: 'Early', eventStart: '2027-02-20' },
  ];
  const panel = () => screen.getByRole('complementary');
  const day = (name: RegExp) => screen.getByRole('button', { name });
  const pickRange = (name: string) => {
    fireEvent.click(screen.getByRole('button', { name: /^Date range/ }));
    fireEvent.click(screen.getByRole('menuitemradio', { name }));
  };
  const listed = () => [...panel().querySelectorAll('.day-list b')].map((b) => b.textContent);

  it('starts on today, marked, and offers what comes next', async () => {
    wideScreen();
    await library(busy, 'calendar');
    expect(day(/Friday, March 12, today/).getAttribute('aria-pressed')).toBe('true');
    expect(within(panel()).getByRole('heading', { name: 'Today · Fri, Mar 12' })).toBeTruthy();
    expect(within(panel()).getByText('Nothing on this day.')).toBeTruthy();
    fireEvent.click(within(panel()).getByRole('button', { name: /^Next: / }));
    expect(day(/Monday, March 15/).getAttribute('aria-pressed')).toBe('true');
  });

  it('shows two on a busy day, then how many more, and lists them all when picked', async () => {
    wideScreen();
    await library(busy, 'calendar');
    const cell = day(/Monday, March 15, 4 entries/).closest('.cell')!;
    expect(cell.querySelectorAll('.mark')).toHaveLength(2);
    fireEvent.click(within(cell as HTMLElement).getByRole('button', { name: '+2 more on March 15' }));
    expect(listed().sort()).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta']);
  });

  it('opens an event from the list and comes back to the same day', async () => {
    wideScreen();
    await library(busy, 'calendar');
    fireEvent.click(day(/Monday, March 15/));
    fireEvent.click(within(panel()).getByRole('button', { name: /^Bravo/ }));
    expect(within(panel()).getByRole('heading', { name: 'Bravo' })).toBeTruthy();
    const back = within(panel()).getByRole('button', { name: 'Back to list' });
    expect(back.className).toBe('btn secondary back'); // a real button, not a breadcrumb
    fireEvent.click(back);
    expect(listed()).toHaveLength(4);
  });

  it('offers every ready-made range', async () => {
    await library(busy, 'calendar');
    fireEvent.click(screen.getByRole('button', { name: /^Date range/ }));
    expect(screen.getAllByRole('menuitemradio').map((i) => i.textContent!.trim())).toEqual([
      'Today', 'Yesterday', 'Tomorrow', 'This week', 'Last week', 'This month', 'Last month', 'This year', 'Last year', 'Custom range',
    ]);
  });

  it('jumps to a range and lists what is in it', async () => {
    wideScreen();
    await library(busy, 'calendar');
    pickRange('Last month');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('February 2027');
    expect(listed()).toEqual(['Early']);
    pickRange('This year');
    expect(listed()).toHaveLength(5);
  });

  it('takes a custom range from two dates', async () => {
    wideScreen();
    await library(busy, 'calendar');
    pickRange('Custom range');
    fireEvent.change(screen.getByRole('textbox', { name: 'From' }), { target: { value: '1 Feb 2027' } });
    fireEvent.blur(screen.getByRole('textbox', { name: 'From' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'To' }), { target: { value: '28 Feb 2027' } });
    fireEvent.blur(screen.getByRole('textbox', { name: 'To' }));
    expect(listed()).toEqual(['Early']);
  });
});

describe('calm highlighting', () => {
  it('tints a week, but not a whole month or year', async () => {
    await library([{ title: 'A', eventStart: '2027-03-15' }], 'calendar');
    const pick = (name: string) => {
      fireEvent.click(screen.getByRole('button', { name: /^Date range/ }));
      fireEvent.click(screen.getByRole('menuitemradio', { name }));
    };
    const tinted = () => document.querySelectorAll('.cell.picked').length;
    pick('This week');
    expect(tinted()).toBe(7);
    pick('This month');
    expect(tinted()).toBe(0);
    pick('This year');
    expect(tinted()).toBe(0);
  });
});

describe('back from an event', () => {
  const screenOf = (min: string[]) => vi.stubGlobal('matchMedia', (query: string) =>
    ({ matches: min.some((m) => query.includes(m)), addEventListener() {}, removeEventListener() {} }));
  const openAlpha = async () => {
    await library([{ title: 'Alpha', eventStart: '2027-03-12' }], 'calendar');
    fireEvent.click(screen.getByRole('button', { name: /^Alpha/ }));
  };

  it('shares one row with the more menu, so no space is left beside either', async () => {
    screenOf(['640', '901']);
    await openAlpha();
    const top = screen.getByRole('button', { name: 'Back to list' }).parentElement!;
    expect(top.className).toBe('detail-top');
    expect(top.querySelector('summary[aria-label="More actions"]')).toBeTruthy();
    expect(document.querySelector('.detail-head summary')).toBeNull();
  });

  it('is in the tablet dialog too, and returns to the day', async () => {
    screenOf(['640']);
    await openAlpha();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Back to list' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('is left to the close button on a phone, with the menu by the title', async () => {
    screenOf([]);
    await openAlpha();
    expect(screen.queryByRole('button', { name: 'Back to list' })).toBeNull();
    expect(document.querySelector('.detail-head summary')).toBeTruthy();
  });

  it('is not offered on the event list, which stays in view', async () => {
    wideScreen();
    await library();
    expect(screen.queryByRole('button', { name: 'Back to list' })).toBeNull();
    expect(document.querySelector('.detail-head summary')).toBeTruthy();
  });
});
