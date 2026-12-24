// @vitest-environment jsdom
import './setup';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EventForm } from '@/components/events/EventForm';
import type { LinkResult } from '@/lib/server/link-reader';
import { IST, makeEvent } from '../fixtures';

const LINK = 'https://events.example.com/jam';

function open(read: (link: string) => Promise<LinkResult> = async () => ({ ok: false }), event?: ReturnType<typeof makeEvent>) {
  render(
    <EventForm event={event} userTz={IST} onReadLink={read} onSubmit={async () => ({ ok: true, id: 'x', message: 'Saved.' })}
      onSaved={vi.fn()} onClose={vi.fn()} onOpenDuplicate={vi.fn()} />,
  );
  return within(screen.getByRole('dialog'));
}
const paste = (form: ReturnType<typeof within>, text = LINK) =>
  act(async () => { fireEvent.paste(form.getByLabelText('Event link or message'), { clipboardData: { getData: () => text } }); });

describe('the add sheet', () => {
  it('asks before Cancel throws away a link typed in', () => {
    const form = open();
    fireEvent.change(form.getByLabelText('Event link or message'), { target: { value: 'https://x' } });
    fireEvent.click(form.getByRole('button', { name: 'Cancel' }));
    const ask = within(screen.getByRole('alertdialog', { name: 'Discard this event?' }));
    expect(document.activeElement).toBe(ask.getByRole('button', { name: 'Keep editing' })); // the safe answer
    fireEvent.click(ask.getByRole('button', { name: 'Keep editing' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('has the link first and the fields right below it, in one step', () => {
    const form = open();
    expect(document.activeElement).toBe(form.getByLabelText('Event link or message'));
    expect(form.getByLabelText('Title')).toBeTruthy();
    expect(form.getByRole('button', { name: 'Save event' })).toBeTruthy();
    expect(form.getByText(/Messages are read on your device/)).toBeTruthy();
  });

  it('checks a link where it is typed, not at the end', () => {
    const form = open();
    const link = form.getByLabelText('Event link or message');
    fireEvent.change(link, { target: { value: 'hello' } });
    fireEvent.blur(link);
    const problem = form.getByText(/That isn’t a link/);
    expect(link.getAttribute('aria-describedby')).toBe(problem.id);
  });

  it('completes an address typed without https', async () => {
    const read = vi.fn(async (): Promise<LinkResult> => ({ ok: true, info: { title: 'T' } }));
    const form = open(read);
    fireEvent.change(form.getByLabelText('Event link or message'), { target: { value: 'events.example.com/jam' } });
    await act(async () => { fireEvent.blur(form.getByLabelText('Event link or message')); });
    expect(read).toHaveBeenCalledWith(LINK);
    expect((form.getByLabelText('Event link or message') as HTMLInputElement).value).toBe(LINK);
  });

  it('a link that reads shows what was found before saving', async () => {
    const form = open(async () => ({ ok: true, info: { title: 'Type Jam', eventStart: '2027-04-10' } }));
    await paste(form);
    expect((form.getByLabelText('Title') as HTMLInputElement).value).toBe('Type Jam');
    expect(form.getByText(/^Title and dates\./)).toBeTruthy();
    expect(form.getByRole('button', { name: 'Save event' })).toBeTruthy();
  });

  it('a link that cannot be read leaves the fields to fill, with a note', async () => {
    const form = open(async () => ({ ok: false }));
    await paste(form);
    expect(form.getByLabelText('Title')).toBeTruthy();
    expect(form.getByText('Couldn’t read that page')).toBeTruthy();
  });

  it('Enter in the link field reads the link', async () => {
    const read = vi.fn(async (): Promise<LinkResult> => ({ ok: true, info: { title: 'T' } }));
    const form = open(read);
    fireEvent.change(form.getByLabelText('Event link or message'), { target: { value: LINK } });
    await act(async () => { fireEvent.keyDown(form.getByLabelText('Event link or message'), { key: 'Enter' }); });
    expect(read).toHaveBeenCalledWith(LINK);
    expect(form.getByLabelText('Title')).toBeTruthy();
  });

  it('Enter on something that is not a link says so and saves nothing', async () => {
    const submit = vi.fn();
    render(<EventForm userTz={IST} onReadLink={async () => ({ ok: false })} onSubmit={submit} onSaved={vi.fn()} onClose={vi.fn()} onOpenDuplicate={vi.fn()} />);
    const link = screen.getByLabelText('Event link or message');
    fireEvent.change(link, { target: { value: 'hello' } });
    expect(fireEvent.keyDown(link, { key: 'Enter' })).toBe(false);
    expect(screen.getByText(/That isn’t a link/)).toBeTruthy();
    expect(submit).not.toHaveBeenCalled();
  });

  it('editing opens straight on the fields', () => {
    const form = open(undefined, makeEvent({ title: 'Existing' }));
    expect((form.getByLabelText('Title') as HTMLInputElement).value).toBe('Existing');
  });
});
