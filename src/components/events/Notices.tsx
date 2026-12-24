'use client';

import { useEffect, useState } from 'react';
import { tabOf } from '@/lib/domain/dates';
import type { EventRecord } from '@/lib/domain/types';
import type { Result } from '@/lib/server/events';
import { Toast } from '@/components/ui/Toast';
import type { useEvents } from '@/components/useEvents';
import type { EventActions } from './actions-type';
import type { SheetState } from './EventSheet';

type State = ReturnType<typeof useEvents>;

/** What to do when the sheet saves: say so, reload, and offer a date if the event has none. */
export function afterSave(state: State, actions: EventActions, setForm: (form: SheetState) => void) {
  return async (result: Extract<Result, { ok: true }>, added: boolean) => {
    setForm(null);
    state.setToast({ message: result.message, open: added ? result.id : undefined });
    const fresh = await actions.listEvents().catch(() => null);
    if (!fresh) return;
    state.setEvents(fresh);
    const saved = fresh.find((e) => e.id === result.id);
    // Deadlines are what people miss, so offer to add one when none is known and it is not over.
    if (added && saved && !saved.registrationClose && !saved.submissionDeadline && tabOf(saved, new Date()) !== 'past') {
      state.setToast({ message: result.message, addDateFor: result.id });
    }
  };
}

const short = (title: string) => (title.length > 60 ? `${title.slice(0, 59).trimEnd()}…` : title);

/** The short messages at the bottom: what just happened, and Undo for a delete. */
export function Notices({
  state, events, onEdit, children,
}: {
  state: State;
  events: EventRecord[];
  onEdit: (event: EventRecord) => void;
  children?: React.ReactNode;
}) {
  const { toast, undo } = state;
  return (
    <div className="toast-area" aria-live="polite">
      {toast && (
        <Toast key={toast.message} message={toast.message} seconds={toast.addDateFor || toast.open ? 10 : 6} onClose={() => state.setToast(null)}
          action={toast.addDateFor ? {
            label: events.find((e) => e.id === toast.addDateFor)?.eventStart ? 'Add deadline' : 'Add date',
            run: () => {
              const event = events.find((e) => e.id === toast.addDateFor);
              state.setToast(null);
              if (event) onEdit(event);
            },
          } : toast.open ? { label: 'See event', href: `/events/${toast.open}` } : undefined} />
      )}
      {children}
      {undo && (
        <Toast key={undo.id} message={undo.title ? `${short(undo.title)} deleted.` : 'Event deleted.'} seconds={10} onClose={() => state.setUndo(null)}
          action={{ label: 'Undo', run: () => void state.restore(undo.id) }} />
      )}
    </div>
  );
}

/** Something is wrong with the reminder emails. It stays until dismissed. */
export function Warning({ warning, actions }: { warning: { message: string; reminderIds: string[] } | null; actions: EventActions }) {
  const [shown, setShown] = useState(warning);
  useEffect(() => setShown(warning), [warning]);
  if (!shown) return null;
  return (
    <div className="warning" role="alert">
      <span>{shown.message}</span>
      <button type="button" className="text-btn" onClick={() => {
        setShown(null);
        if (shown.reminderIds.length) void actions.dismissWarning(shown.reminderIds);
      }}>Dismiss</button>
    </div>
  );
}
