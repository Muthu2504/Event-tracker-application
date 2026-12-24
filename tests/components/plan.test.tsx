// @vitest-environment jsdom
import './setup';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EventPage } from '@/components/events/EventPage';
import { Home } from '@/components/home/Home';
import { IST } from '../fixtures';
import { harness, NOW } from './harness';

const ID = '3f1b2c4d-1111-4222-8333-444455556666';
async function setUp(over: object = {}) {
  const h = harness();
  await h.actions.createEvent({ title: 'Poster Prize', timezone: IST, submissionDeadline: '2027-03-22', status: 'registered', ...over }, { requestId: ID });
  return h;
}
const page = async (h: ReturnType<typeof harness>) => {
  render(<EventPage events={await h.actions.listEvents()} eventId={ID} userTz={IST} now={NOW} actions={h.actions} practice={false} navigate={() => {}} />);
};
const press = (name: string) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });

describe('the plan on an event', () => {
  it('is suggested, can be changed, and is saved', async () => {
    const h = await setUp();
    await page(h);
    await press('Make a plan');
    expect(screen.getAllByRole('textbox', { name: /^Step \d/ })).toHaveLength(5);
    expect(screen.queryByRole('button', { name: 'Add a step' })).toBeNull(); // five is the most
    await press('Remove step 1');
    fireEvent.change(screen.getByRole('textbox', { name: 'Step 1' }), { target: { value: 'Sketches' } });
    await press('Save plan');
    expect((await h.store.getEvent(ID))!.plan!.map((s) => s.text)).toEqual(['Sketches', 'Design', 'Export and check', 'Submit']);
    expect(document.activeElement?.textContent).toBe('Plan for submitting');

    await act(async () => { fireEvent.click(screen.getByRole('checkbox', { name: /Sketches/ })); });
    expect((await h.store.getEvent(ID))!.plan![0].done).toBe(true);
  });

  it('refuses a step after the work is due', async () => {
    const h = await setUp();
    await page(h);
    await press('Make a plan');
    fireEvent.change(screen.getByLabelText('Date for step 5'), { target: { value: '30 Mar 2027' } });
    fireEvent.blur(screen.getByLabelText('Date for step 5'));
    await press('Save plan');
    expect(screen.getByRole('alert').textContent).toMatch(/The work is due .*22 Mar/);
    expect((await h.store.getEvent(ID))!.plan).toBeUndefined();
  });

  it('survives an edit of the event, and is not there without a submission', async () => {
    const h = await setUp();
    await h.actions.savePlan(ID, [{ text: 'Concept', by: '2027-03-14', done: false }]);
    await h.actions.updateEvent(ID, { title: 'New name', timezone: IST, submissionDeadline: '2027-03-22' });
    expect((await h.store.getEvent(ID))!.plan).toHaveLength(1);
    await h.actions.updateEvent(ID, { title: 'New name', timezone: IST, eventStart: '2027-03-22' });
    await page(h);
    expect(screen.queryByText('Plan for submitting')).toBeNull();
    expect(await h.actions.savePlan(ID, Array(6).fill({ text: 'x', by: '2027-03-14', done: false }))).toMatchObject({ ok: false });
  });

  it('shows today’s step on Home, and it can be ticked off there', async () => {
    const h = await setUp();
    await h.actions.savePlan(ID, [{ text: 'Finish the concept', by: '2027-03-12', done: false }, { text: 'Submit', by: '2027-03-22', done: false }]);
    render(<Home events={await h.actions.listEvents()} userTz={IST} now={NOW} actions={h.actions} warning={null} practice={false} />);
    const lead = within(screen.getByRole('region', { name: 'Next up' }));
    expect(lead.getByText('Today: Finish the concept')).toBeTruthy();
    await press('Done: Finish the concept');
    expect(lead.queryByText(/Finish the concept/)).toBeNull();
    expect((await h.store.getEvent(ID))!.plan![0].done).toBe(true);
  });
});
