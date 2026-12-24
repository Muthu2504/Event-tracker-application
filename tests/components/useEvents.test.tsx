// @vitest-environment jsdom
import './setup';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useEvents } from '@/components/useEvents';
import { IST } from '../fixtures';
import { harness, NOW } from './harness';

const ID = '3f1b2c4d-1111-4222-8333-44445555666';

let initial: Awaited<ReturnType<ReturnType<typeof harness>['store']['listEvents']>> = [];

async function ready(overrides: Partial<ReturnType<typeof harness>['actions']> = {}) {
  const h = harness();
  await h.actions.createEvent({ timezone: IST, title: 'Build Weekend', registrationClose: '2027-03-20' }, { requestId: `${ID}0` });
  initial = await h.store.listEvents();
  const actions = { ...h.actions, ...overrides };
  const hook = renderHook(() => useEvents({ events: initial, actions, now: NOW }));
  return { h, hook };
}

describe('useEvents', () => {
  it('setStatus updates at once and keeps it after the server confirms', async () => {
    const { h, hook } = await ready();
    const id = initial[0].id;
    await act(async () => { hook.result.current.setStatus(id, 'registered'); });
    expect(hook.result.current.events[0].status).toBe('registered');
    await waitFor(async () => expect((await h.store.listEvents())[0].status).toBe('registered'));
    expect(hook.result.current.events[0].status).toBe('registered');
  });

  it('a failed save puts the status back and shows the message', async () => {
    const { hook } = await ready({ setStatus: async () => ({ ok: false, message: 'No luck.' }) });
    const id = initial[0].id;
    await act(async () => { hook.result.current.setStatus(id, 'registered'); });
    await waitFor(() => expect(hook.result.current.toast?.message).toBe('No luck.'));
    expect(hook.result.current.events[0].status).toBe('saved');
  });

  it('a server that cannot be reached still restores the status', async () => {
    const { hook } = await ready({
      setStatus: async () => { throw new Error('offline'); },
      listEvents: async () => { throw new Error('offline'); },
    });
    const id = initial[0].id;
    await act(async () => { hook.result.current.setStatus(id, 'registered'); });
    await waitFor(() => expect(hook.result.current.toast?.message).toBe('Something went wrong. Try again.'));
    expect(hook.result.current.events[0].status).toBe('saved');
  });

  it('delete removes the event and offers undo; undo restores it', async () => {
    const { h, hook } = await ready();
    const id = initial[0].id;
    await act(async () => { hook.result.current.remove(id); });
    expect(hook.result.current.events).toHaveLength(0);
    await waitFor(() => expect(hook.result.current.undo?.id).toBe(id));
    await act(async () => { hook.result.current.restore(id); });
    await waitFor(() => expect(hook.result.current.events).toHaveLength(1));
    expect(await h.store.listEvents()).toHaveLength(1);
    expect(hook.result.current.undo).toBeNull();
  });

  it('the clock follows the server time', async () => {
    const { hook } = await ready();
    expect(hook.result.current.now.toISOString()).toBe(NOW);
  });

  it('catches up on time and data when the tab is seen again', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const { h, hook } = await ready();
      await h.actions.createEvent({ timezone: IST, title: 'From phone' }, { requestId: `${ID}9` });
      vi.setSystemTime(Date.now() + 3 * 86_400_000);
      await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
      await waitFor(() => expect(hook.result.current.events.map((e) => e.title)).toContain('From phone'));
      expect(hook.result.current.now.getTime()).toBeGreaterThan(new Date(NOW).getTime() + 86_400_000);
    } finally {
      vi.useRealTimers();
    }
  });
});
