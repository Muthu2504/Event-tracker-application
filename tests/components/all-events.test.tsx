// @vitest-environment jsdom
import './setup';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AllEvents } from '@/components/events/AllEvents';
import { IST } from '../fixtures';
import { harness, NOW } from './harness';

const id = (i: number) => `3f1b2c4d-1111-4222-8333-${String(i).padStart(12, '0')}`;

async function setup(inputs: Record<string, unknown>[] = [], view: 'list' | 'calendar' = 'list') {
  const h = harness();
  for (const [i, input] of inputs.entries()) {
    await h.actions.createEvent({ timezone: IST, ...input }, { requestId: id(i + 1) });
  }
  return render(<AllEvents events={await h.store.listEvents()} userTz={IST} now={NOW} actions={h.actions} warning={null} initialView={view} />);
}
const headings = () => screen.queryAllByRole('heading', { level: 2 }).map((h) => h.firstChild!.textContent);
const rows = (list: string) => within(screen.getByRole('list', { name: list })).getAllByRole('link').map((a) => a.textContent!);
const show = (name: string) => fireEvent.click(within(screen.getByRole('group', { name: 'Show' })).getByRole('button', { name }));

const march = { title: 'Design Systems Night', eventStart: '2027-03-20T18:00' };
const april = { title: 'UX India Summit', eventStart: '2027-04-05' };
const april2 = { title: 'Typographics', eventStart: '2027-04-09' };
const close = { title: 'Framer Lab', registrationClose: '2027-03-14' };

describe('the list', () => {
  it('groups by time left, then by month, nearest first', async () => {
    await setup([april2, march, april, close, { title: 'Someday' }]);
    expect(headings()).toEqual(['Next 3 days', 'Next 10 days', 'April', 'No date yet']);
    expect(rows('April')[0]).toContain('UX India Summit');
    expect(rows('April')[1]).toContain('Typographics');
    expect(rows('Next 3 days')[0]).toContain('Register by Sun 14 Mar');
    expect(rows('No date yet')[0]).toContain('Add a date to get emails');
  });

  it('starts with what is on now', async () => {
    await setup([close, { title: 'Festival', eventStart: '2027-03-11', eventEnd: '2027-03-20' }]);
    expect(headings()[0]).toBe('On now');
    expect(rows('On now')[0]).toContain('Until Sat 20 Mar');
    expect(rows('On now')[0]).not.toContain('On now'); // the heading has said it
  });

  it('says Today for an event that is on for just today', async () => {
    await setup([{ title: 'Workshop', eventStart: '2027-03-12T09:00' }]);
    expect(rows('On now')[0]).toMatch(/Workshop.*Today/);
  });

  it('keeps finished and skipped events under Past, latest first, saying which', async () => {
    await setup([
      { title: 'Not for me', eventStart: '2027-02-25', status: 'skipped' },
      { title: 'Old news', eventStart: '2027-02-01', eventEnd: '2027-02-02' },
      march,
    ]);
    expect(headings()).toEqual(['Next 10 days']);
    show('Past');
    expect(headings()).toEqual(['Past']);
    expect(rows('Past')[0]).toMatch(/Not for me.*Not going/);
    expect(rows('Past')[1]).toMatch(/Old news.*Ended/);
  });

  it('filters what is left to do and where you are going', async () => {
    await setup([close, march, { ...april, status: 'registered' }]);
    show('To do');
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(rows('Next 3 days')[0]).toContain('Framer Lab');
    show('Going');
    expect(rows('April')[0]).toMatch(/UX India Summit.*Going/);
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  it('links each row to its event page', async () => {
    await setup([march]);
    expect(screen.getByRole('link', { name: /Design Systems Night/ }).getAttribute('href')).toBe(`/events/${id(1)}`);
  });

  it('has search only on a long list; it narrows, and says so when nothing matches', async () => {
    const few = Array.from({ length: 8 }, (_, i) => ({ title: `Event ${i + 1}`, eventStart: '2027-04-01' }));
    const { unmount } = await setup(few);
    expect(screen.queryByRole('searchbox')).toBeNull();
    unmount();
    await setup([...few, { title: 'Needle', eventStart: '2027-04-02', organizer: 'Studio North' }]);
    const box = screen.getByRole('searchbox', { name: 'Search events' });
    for (const term of ['needle', 'studio n']) {
      fireEvent.change(box, { target: { value: term } });
      expect(screen.getAllByRole('listitem')).toHaveLength(1);
    }
    fireEvent.change(box, { target: { value: 'zzz' } });
    expect(screen.getByRole('status').textContent).toContain('No match for “zzz”');
    expect(screen.queryByRole('button', { name: 'Clear filter' })).toBeNull(); // one way out, not two
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect((box as HTMLInputElement).value).toBe('');
    expect(document.activeElement).toBe(box);
  });

  it('says so when the list is empty, and offers the way forward', async () => {
    await setup();
    expect(screen.getByText('No events yet')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add event' }));
    expect(screen.getByRole('dialog', { name: 'Add event' })).toBeTruthy();
  });

  it('explains each empty filter in the same way', async () => {
    await setup([{ title: 'Someday' }]);
    for (const [name, title] of [['To do', 'Nothing left to do'], ['Going', 'Not going to anything yet'], ['Past', 'No past events']]) {
      show(name);
      const said = within(screen.getByRole('status'));
      expect(said.getByRole('heading').textContent).toBe(title);
      expect(said.getByRole('heading').nextElementSibling!.textContent).toMatch(/\.$/);
    }
  });

  it('offers one Clear filter when the chosen dates are empty', async () => {
    window.history.replaceState(null, '', '/events');
    await setup([march]);
    fireEvent.click(screen.getByRole('button', { name: /^Dates:/ }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Today' }));
    const said = within(screen.getByRole('status'));
    expect(said.getByRole('heading').textContent).toBe('Nothing on this day');
    expect(screen.getAllByRole('button', { name: 'Clear filter' })).toHaveLength(1);
    fireEvent.click(said.getByRole('button', { name: 'Clear filter' }));
    expect(headings()).toEqual(['Next 10 days']);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Dates: Any date' }));
  });

  it('points to Past when nothing is ahead', async () => {
    await setup([{ title: 'Old news', eventStart: '2027-02-01' }]);
    expect(screen.getByText('Nothing ahead')).toBeTruthy();
  });
});

describe('the calendar', () => {
  const range = () => screen.getAllByRole('heading', { level: 2 })[0].textContent;
  const day = (name: string) => screen.getByRole('heading', { level: 3, name }).closest('div')!;
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

  it('switches with the toggle and back, and the address follows', async () => {
    await setup([march]);
    press('Calendar');
    expect(range()).toBe('8 Mar to 11 Apr');
    expect(window.location.search).toBe('?view=calendar');
    press('List');
    expect(headings()).toEqual(['Next 10 days']);
    expect(window.location.search).toBe('');
  });

  it('writes what is on in the day itself, and links to it', async () => {
    await setup([{ title: 'Framer Lab', registrationClose: '2027-03-20' }, march], 'calendar');
    const links = within(day('Sat 20 Mar')).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(expect.arrayContaining(['Framer LabRegistration closes', 'Design Systems NightStarts']));
    expect(links[0].getAttribute('href')).toMatch(/^\/events\//);
  });

  it('shows two a day, and the rest on request', async () => {
    await setup(['A', 'B', 'C', 'D'].map((title) => ({ title, eventStart: '2027-03-20' })), 'calendar');
    expect(within(day('Sat 20 Mar')).getAllByRole('link')).toHaveLength(2);
    press('2 more');
    expect(within(day('Sat 20 Mar')).getAllByRole('link')).toHaveLength(4);
  });

  it('marks today, and moves four weeks at a time, into the past as well', async () => {
    await setup([march], 'calendar');
    expect(day('Today').className).toContain('today');
    press('Later');
    expect(range()).toBe('5 Apr to 9 May');
    expect(screen.getByText('Nothing in these weeks')).toBeTruthy();
    press('Clear filter');
    press('Earlier');
    expect(range()).toBe('8 Feb to 14 Mar');
  });

  const pick = (name: string) => {
    fireEvent.click(screen.getByRole('button', { name: /^Dates: / }));
    fireEvent.click(screen.getByRole('menuitemradio', { name }));
  };
  const links = () => screen.queryAllByRole('link').map((a) => a.textContent);

  it.each([
    ['Today', 'Friday 12 March', ['On todayStarts']],
    ['Yesterday', 'Thursday 11 March', ['The day beforeStarts']],
    ['Last week', '1 Mar to 7 Mar', ['Last weekStarts']],
    ['This month', 'March 2027', ['Last weekStarts', 'The day beforeStarts', 'On todayStarts', 'Design Systems NightStarts']],
  ])('shows only %s', async (name, title, titles) => {
    await setup([{ title: 'Last week', eventStart: '2027-03-03' }, { title: 'The day before', eventStart: '2027-03-11' }, { title: 'On today', eventStart: '2027-03-12' }, march, april], 'calendar');
    pick(name);
    expect(range()).toBe(title);
    expect(links()).toEqual(titles);
  });

  it('shows a year by month, and opens a month from it', async () => {
    await setup([march, april, april2, { title: 'Next year', eventStart: '2028-01-10' }], 'calendar');
    pick('This year');
    expect(range()).toBe('2027');
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(12);
    expect(links()).toEqual(['Design Systems NightSat 20, starts', 'UX India SummitMon 5, starts', 'TypographicsFri 9, starts']);
    press('April');
    expect(range()).toBe('April 2027');
    expect(window.location.search).toBe('?view=calendar&by=month&from=2027-04-01&to=2027-04-30');
    pick('This month');
    expect(window.location.search).toBe('?view=calendar&show=this-month');
  });

  it('clears the dates and the filter together, and only offers it when there is something to clear', async () => {
    await setup([march, april], 'calendar');
    const clear = () => screen.queryByRole('button', { name: 'Clear filter' });
    expect(clear()).toBeNull();
    show('Going');
    expect(clear()).toBeTruthy();
    pick('Yesterday');
    expect(links()).toEqual([]);
    fireEvent.click(clear()!);
    expect(range()).toBe('8 Mar to 11 Apr');
    expect(links()).toEqual(['Design Systems NightStarts', 'UX India SummitStarts']);
    expect(screen.getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe('true');
    expect(window.location.search).toBe('?view=calendar');
    expect(clear()).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Dates: / }));
  });

  it('takes custom dates, and waits while they make no sense', async () => {
    await setup([march, april], 'calendar');
    pick('Custom dates');
    const box = (name: string) => screen.getByRole('textbox', { name });
    fireEvent.change(box('From'), { target: { value: '1 Apr 2027' } });
    fireEvent.change(box('To'), { target: { value: '6 Apr 2027' } });
    expect(range()).toBe('1 Apr to 6 Apr');
    expect(links()).toEqual(['UX India SummitStarts']);
    fireEvent.change(box('To'), { target: { value: '6 Mar 2027' } });
    expect(screen.getByRole('alert').textContent).toContain('“From” is after “To”');
    expect(range()).toBe('1 Apr to 6 Apr');
    fireEvent.change(box('From'), { target: { value: '1 Mar 2027' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(range()).toBe('1 Mar to 6 Mar');
    expect(screen.getByText('Nothing in these dates')).toBeTruthy();
  });

  it('counts an event that began earlier as on today, and leaves past dates without a colour', async () => {
    await setup([{ title: 'Festival', eventStart: '2027-03-09', eventEnd: '2027-03-14' }, { title: 'Missed', registrationClose: '2027-03-10', eventStart: '2027-05-01' }], 'calendar');
    pick('Today');
    expect(links()).toEqual(['FestivalContinues']);
    pick('This week');
    expect(links()).toEqual(['FestivalStarts', 'MissedRegistration closes', ...Array(4).fill('FestivalContinues'), 'FestivalEnds']);
    expect(within(day('Wed 10 Mar')).getAllByRole('link')[0].hasAttribute('data-tone')).toBe(false);
    expect(within(day('Today')).getByRole('link').getAttribute('data-tone')).toBe('now');
  });
});

describe('dates in the list', () => {
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  const pick = (name: string) => {
    fireEvent.click(screen.getByRole('button', { name: /^Dates: / }));
    fireEvent.click(screen.getByRole('menuitemradio', { name }));
  };
  const lists = () => screen.queryAllByRole('list').map((l) => l.getAttribute('aria-label'));
  const old = { title: 'Old news', eventStart: '2027-03-03' };

  it('starts with any date, and shows what fell in the chosen ones under their day', async () => {
    await setup([old, { title: 'Still open', registrationClose: '2027-03-04', eventStart: '2027-05-01' }, march]);
    expect(screen.getByRole('button', { name: 'Dates: Any date' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Clear filter' })).toBeNull();
    pick('Last week');
    expect(lists()).toEqual(['Wed 3 Mar', 'Thu 4 Mar']);
    expect(rows('Wed 3 Mar')[0]).toMatch(/Old news.*Started/);
    expect(rows('Thu 4 Mar')[0]).toMatch(/Still open.*Registration closed/);
    expect(window.location.search).toBe('?show=last-week');
    press('Clear filter');
    expect(lists()).toEqual(['Next 10 days', 'May']);
    expect(window.location.search).toBe('');
  });

  it('shows a year by month, with the day in the row', async () => {
    await setup([march, april, april2]);
    pick('This year');
    expect(lists()).toEqual(['March', 'April']);
    expect(rows('April')[0]).toContain('Starts Mon 5 Apr');
  });

  it('counts a running event as on today, on one line', async () => {
    await setup([{ title: 'Festival', eventStart: '2027-03-11', eventEnd: '2027-03-14' }]);
    pick('Today');
    expect(rows('Today')).toHaveLength(1);
    pick('This week');
    expect(lists()).toEqual(['Thu 11 Mar']);
  });

  it('keeps the dates when the view changes, and works with Going', async () => {
    await setup([march, { ...april, status: 'registered' }]);
    pick('This month');
    press('Calendar');
    expect(screen.getByRole('button', { name: 'Dates: This month' })).toBeTruthy();
    press('List');
    expect(lists()).toEqual(['Sat 20 Mar']);
    show('Going');
    expect(screen.getByText('Nothing in this month')).toBeTruthy();
    press('Later');
    expect(rows('Mon 5 Apr')[0]).toContain('UX India Summit');
  });
});
