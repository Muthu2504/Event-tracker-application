// @vitest-environment jsdom
import './setup';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Library } from '@/components/events/Library';
import { IST } from '../fixtures';
import { harness, NOW } from './harness';

async function open(fields: Record<string, unknown>) {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  const h = harness();
  await h.actions.createEvent({ timezone: IST, title: 'Soon', ...fields }, { requestId: '3f1b2c4d-1111-4222-8333-444455559991' });
  render(<Library events={await h.store.listEvents()} userTz={IST} now={NOW} actions={h.actions} warning={null} />);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^Soon/ })); });
  return within(screen.getByRole('complementary', { name: 'Event details' }));
}
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('add to calendar', () => {
  it('offers Google, Outlook and a file for the date that matters', async () => {
    const panel = await open({ registrationClose: '2027-03-14' });
    const google = panel.getByRole('link', { name: 'Google Calendar' });
    expect(google.getAttribute('href')).toContain('calendar.google.com');
    expect(new URL(google.getAttribute('href')!).searchParams.get('text')).toBe('Registration closes: Soon');
    expect(google.getAttribute('target')).toBe('_blank');
    expect(panel.getByRole('link', { name: 'Outlook' }).getAttribute('href')).toContain('outlook.live.com');
    expect(panel.getByRole('button', { name: 'Download .ics' })).toBeTruthy();
  });

  it('is left out when there is no upcoming date', async () => {
    const panel = await open({});
    expect(panel.queryByRole('link', { name: 'Google Calendar' })).toBeNull();
  });
});
