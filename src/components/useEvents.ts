'use client';

import { useCallback, useEffect, useState } from 'react';
import type { EventRecord, PlanStep, Status } from '@/lib/domain/types';
import type { Result } from '@/lib/server/events';
import type { EventActions } from './events/actions-type';

export type Notice = { message: string; addDateFor?: string; /** An event just added, to open from here. */ open?: string } | null;

/**
 * What every screen does with its events: show them, change one at once and confirm with the
 * server, put it back if that fails, offer undo after a delete, and keep the clock in step with
 * the server's.
 */
export function useEvents({ events: fromServer, actions, now: serverNow }: {
  events: EventRecord[];
  actions: EventActions;
  now: string;
}) {
  const [events, setEvents] = useState(fromServer);
  const [now, setNow] = useState(() => new Date(serverNow));
  const [toast, setToast] = useState<Notice>(null);
  const [undo, setUndo] = useState<{ id: string; title?: string } | null>(null);

  useEffect(() => setEvents(fromServer), [fromServer]);

  const refresh = useCallback(async () => {
    try {
      setEvents(await actions.listEvents());
      return true;
    } catch {
      return false;
    }
  }, [actions]);

  // Countdowns follow the server's clock. A tab seen again after sleep reloads the events.
  useEffect(() => {
    const offset = new Date(serverNow).getTime() - Date.now();
    const tick = () => setNow(new Date(Date.now() + offset));
    const seen = () => {
      if (document.visibilityState !== 'visible') return;
      tick();
      void refresh();
    };
    const timer = setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', seen);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', seen);
    };
  }, [serverNow, refresh]);

  /** Runs a change, then shows what the server really holds. */
  const change = useCallback(
    async (run: () => Promise<Result>, done?: (r: Extract<Result, { ok: true }>) => Notice): Promise<boolean> => {
      const before = events; // restored if the change fails and the server can't be asked
      let failed = false;
      try {
        const result = await run();
        if (result.ok) {
          const notice = done?.(result);
          if (notice) setToast(notice);
        } else {
          failed = true;
          setToast({ message: result.message ?? Object.values(result.errors ?? {})[0] ?? 'That did not work.' });
        }
      } catch {
        failed = true;
        setToast({ message: 'Something went wrong. Try again.' });
      }
      if (!(await refresh())) {
        if (failed) setEvents(before);
        else setToast({ message: "Couldn't refresh. Reload the page." });
      }
      return !failed;
    },
    [events, refresh],
  );

  const optimistic = useCallback(
    (id: string, patch: Partial<EventRecord>) => setEvents((list) => list.map((e) => (e.id === id ? { ...e, ...patch } : e))),
    [],
  );

  const setStatus = (id: string, status: Status) => {
    optimistic(id, { status });
    return change(() => actions.setStatus(id, status));
  };

  const remove = (id: string) => {
    const title = events.find((e) => e.id === id)?.title;
    setEvents((list) => list.filter((e) => e.id !== id));
    return change(() => actions.deleteEvent(id), () => {
      setUndo({ id, title });
      return null;
    });
  };

  const savePlan = (id: string, plan: PlanStep[]) => {
    optimistic(id, { plan });
    return change(() => actions.savePlan(id, plan));
  };

  const restore = (id: string) => {
    setUndo(null);
    return change(() => actions.restoreEvent(id));
  };

  return { events, setEvents, now, toast, setToast, undo, setUndo, refresh, change, optimistic, setStatus, savePlan, remove, restore };
}
