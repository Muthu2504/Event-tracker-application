// @vitest-environment jsdom
import './setup';
import { act, screen } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { EventForm } from '@/components/events/EventForm';
import { IST } from '../fixtures';

const value = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;

/** The form as the server sends it, used before its scripts have arrived. */
async function early(text: string, title = '') {
  const read = vi.fn(async () => ({ ok: true as const, info: { title: 'From the page', eventStart: '2027-04-10' } }));
  const form = <EventForm userTz={IST} onReadLink={read} onSubmit={vi.fn()} onSaved={vi.fn()} onClose={vi.fn()} onOpenDuplicate={vi.fn()} />;
  const box = document.createElement('div');
  document.body.append(box);
  box.innerHTML = renderToString(form);
  (screen.getByLabelText('Event link or message') as HTMLTextAreaElement).value = text;
  (screen.getByLabelText('Title') as HTMLInputElement).value = title;
  const root = await act(async () => hydrateRoot(box, form));
  return { read, done: () => act(async () => { root.unmount(); box.remove(); }) };
}

it('reads a message pasted before the form was ready', async () => {
  const { read, done } = await early('Type Jam 2027\nDate: 10 April 2027\nRegister by 5 April 2027');
  expect(value('Title')).toBe('Type Jam 2027');
  expect(value('Registration closes')).toBe('5 Apr 2027');
  expect(screen.getByText('Filled in from your message')).toBeTruthy();
  expect(read).not.toHaveBeenCalled();
  await done();
});

it('reads a link pasted before the form was ready, and keeps a title typed by then', async () => {
  const { read, done } = await early('https://events.example.com/jam', 'Mine');
  expect(read).toHaveBeenCalledExactlyOnceWith('https://events.example.com/jam');
  expect(value('Title')).toBe('Mine');
  expect(value('Starts')).toBe('10 Apr 2027');
  await done();
});
