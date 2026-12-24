// @vitest-environment jsdom
import './setup';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Home } from '@/components/home/Home';
import * as poster from '@/components/events/poster';
import type { PosterMode, PosterResult } from '@/lib/server/poster-reader';
import { IST } from '../fixtures';
import { harness, NOW } from './harness';

const BUTTON = { name: /^Use a poster or screenshot/ };
async function open(read: (form: FormData) => Promise<PosterResult>, posters: PosterMode = 'on') {
  const h = harness();
  Object.assign(h.actions, { readPoster: read, posters });
  render(<Home events={[]} userTz={IST} now={NOW} actions={h.actions} warning={null} practice={false} />);
  await act(async () => { window.dispatchEvent(new Event('pinned:add')); });
  return within(screen.getByRole('dialog', { name: 'Add event' }));
}
let n = 0;
const picture = () => new File(['x'], `poster-${n++}.png`, { type: 'image/png' });
const choose = (form: ReturnType<typeof within>, file = picture()) =>
  act(async () => { fireEvent.change(form.getByLabelText('Poster or screenshot'), { target: { files: [file] } }); });
const value = (form: ReturnType<typeof within>, label: string) => (form.getByLabelText(label) as HTMLInputElement).value;
const found: PosterResult = { ok: true, link: 'https://jam.example.com/x', info: { title: 'Type Jam', eventStart: '2027-04-10', sources: { eventStart: 'From your poster: “10 April 2027”.' } } };

beforeEach(() => { vi.spyOn(poster, 'shrink').mockResolvedValue(new Blob(['small'], { type: 'image/jpeg' })); });

describe('adding an event from a poster', () => {
  it('says where the picture goes, shows that it is reading, then what it filled', async () => {
    let done!: (r: PosterResult) => void;
    const read = vi.fn((_: FormData) => new Promise<PosterResult>((resolve) => { done = resolve; }));
    const form = await open(read);
    expect(form.getByRole('status').textContent).toContain('Pictures are sent to an AI service');
    await choose(form);
    expect(form.getByRole('status').textContent).toContain('Reading your picture…');
    expect((form.getByRole('button', BUTTON) as HTMLButtonElement).disabled).toBe(true);
    expect((read.mock.calls[0][0].get('picture') as File).size).toBe(5); // the small copy, not the original
    await act(async () => { done(found); });
    expect(form.getByText('Filled in from your poster')).toBeTruthy();
    expect(form.getByText('Title, dates and link. Check before you save. AI can misread a date.')).toBeTruthy();
    expect(form.getByText('From your poster: “10 April 2027”.')).toBeTruthy();
    expect([value(form, 'Title'), value(form, 'Starts'), value(form, 'Event link or message')]).toEqual(['Type Jam', '10 Apr 2027', 'https://jam.example.com/x']);
  });

  it('never passes sample details off as real', async () => {
    const form = await open(async () => ({ ...found, sample: true }) as PosterResult, 'sample');
    expect(form.getByRole('status').textContent).toContain('sample details until AI is connected');
    await choose(form);
    expect(form.getByText('AI isn’t connected yet, so these are not from your picture.')).toBeTruthy();
  });

  it('is not offered when it cannot work', async () => {
    const form = await open(async () => found, 'off');
    expect(form.queryByRole('button', BUTTON)).toBeNull();
    expect(form.getByRole('status').textContent).not.toContain('AI');
  });

  it('answers every way it can fail, and the form still works', async () => {
    let result: PosterResult = { ok: false };
    const form = await open(async () => result);
    await choose(form);
    expect(form.getByText('Couldn’t read that picture')).toBeTruthy();
    result = { ok: false, limit: true };
    await choose(form);
    expect(form.getByText('You’ve reached today’s limit for pictures')).toBeTruthy();
    result = { ok: true, info: {} };
    await choose(form);
    expect(form.getByText('Couldn’t find an event in that picture')).toBeTruthy();
    vi.spyOn(poster, 'shrink').mockResolvedValue(null);
    await choose(form);
    expect(form.getByText('Couldn’t open that picture')).toBeTruthy();
    expect((form.getByRole('button', BUTTON) as HTMLButtonElement).disabled).toBe(false);
  });

  it('takes a pasted or dropped picture, and asks once for the same one', async () => {
    const read = vi.fn(async () => found);
    const form = await open(read);
    const file = picture();
    await act(async () => { fireEvent.paste(form.getByLabelText('Event link or message'), { clipboardData: { files: [file], getData: () => '' } }); });
    expect(value(form, 'Title')).toBe('Type Jam');
    fireEvent.click(form.getByRole('button', { name: 'Clear form' }));
    await act(async () => { fireEvent.drop(form.getByLabelText('Title'), { dataTransfer: { files: [file], types: ['Files'] } }); });
    expect(value(form, 'Title')).toBe('Type Jam');
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('shows where to drop, takes a drop anywhere, and says when it is not a picture', async () => {
    const read = vi.fn(async () => found);
    const form = await open(read);
    const files = (file: File) => ({ dataTransfer: { files: [file], types: ['Files'] } });
    fireEvent.dragOver(document.body, files(picture()));
    expect(form.getByText('Drop it to fill in the form')).toBeTruthy();
    fireEvent.dragLeave(document.body, { relatedTarget: null });
    expect(form.getByRole('button', BUTTON)).toBeTruthy();
    fireEvent.dragOver(document.body, { dataTransfer: { files: [], types: ['text/plain'] } }); // dragging words is not this
    expect(form.getByRole('button', BUTTON)).toBeTruthy();
    await act(async () => { fireEvent.drop(document.body, files(new File(['x'], 'a.pdf', { type: 'application/pdf' }))); });
    expect(form.getByText('That isn’t a picture')).toBeTruthy();
    expect(read).not.toHaveBeenCalled();
    await act(async () => { fireEvent.drop(document.body, files(picture())); });
    expect(value(form, 'Title')).toBe('Type Jam');
  });

  it('keeps what you typed, and stays clear when cleared while reading', async () => {
    let done!: (r: PosterResult) => void;
    const form = await open(() => new Promise((resolve) => { done = resolve; }));
    fireEvent.change(form.getByLabelText('Title'), { target: { value: 'Mine' } });
    await choose(form);
    await act(async () => { done(found); });
    expect(value(form, 'Title')).toBe('Mine');
    await choose(form);
    fireEvent.click(form.getByRole('button', { name: 'Clear form' }));
    await act(async () => { done(found); });
    expect(value(form, 'Title')).toBe('');
  });

  it('says at the top and under the date when the event is already over, and still lets it be saved', async () => {
    const form = await open(async () => ({ ok: true, info: { title: 'designMyx', eventStart: '2024-11-30T10:00', location: 'Myntra Office, Bengaluru' } }));
    await choose(form);
    expect(form.getByText('This event is already over').closest('.reading')!.getAttribute('data-state')).toBe('problem');
    expect(form.getByLabelText('Starts').closest('.field')!.hasAttribute('data-wrong')).toBe(true);
    expect(form.getByText('Filled in from your poster. Check the date, or save it as a record.')).toBeTruthy();
    expect(form.queryByText(/we’ll email you before it starts/)).toBeNull();
    expect(form.getAllByText('This date has passed. Is the year right?')).toHaveLength(1);
    expect((form.getByRole('button', { name: 'Save event' }) as HTMLButtonElement).disabled).toBe(false);
  });
});
