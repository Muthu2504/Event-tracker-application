'use client';

import { useEffect, useState } from 'react';
import type { EventRecord } from '@/lib/domain/types';
import type { Result } from '@/lib/server/events';
import type { EventActions } from './actions-type';
import { onAddRequest } from './add-request';
import { EventForm } from './EventForm';
import { takeShared } from '@/lib/shared-text';

export type SheetState = { event?: EventRecord; link?: string; /** Text shared from another app. */ shared?: string } | null;

/** Whether the add/edit sheet is open. `N`, the + button and `?add=1` open it. */
export function useSheet(initialSearch = '') {
  const [form, setForm] = useState<SheetState>(() => (new URLSearchParams(initialSearch).has('add') ? {} : null));
  useEffect(() => {
    // The address opened the form; a refresh must not open it again.
    const here = new URL(window.location.href);
    if (here.searchParams.has('add')) {
      here.searchParams.delete('add');
      window.history.replaceState(null, '', here.pathname + here.search);
    }
    const shared = takeShared();
    if (shared) setForm({ shared });
    // Pressed again while it is open, it stays as it is.
    const add = () => setForm((now) => now ?? {});
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('[aria-modal="true"]')) return;
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        add();
      }
    };
    window.addEventListener('keydown', onKey);
    const stop = onAddRequest(add);
    return () => {
      window.removeEventListener('keydown', onKey);
      stop();
    };
  }, []);
  return [form, setForm] as const;
}

/** The sheet for adding an event or changing one. */
export function EventSheet({
  form, userTz, actions, refresh, onClose, onSaved, onOpenDuplicate,
}: {
  form: NonNullable<SheetState>;
  userTz: string;
  actions: EventActions;
  refresh: () => Promise<boolean>;
  onClose: () => void;
  onSaved: (result: Extract<Result, { ok: true }>, added: boolean) => void;
  onOpenDuplicate: (id: string) => void;
}) {
  return (
    <EventForm
      event={form.event}
      initialLink={form.link}
      initialText={form.shared}
      userTz={userTz}
      onReadLink={actions.readLink}
      posters={actions.posters}
      onReadPoster={actions.readPoster}
      onSubmit={async (input, options) => {
        const result = form.event
          ? await actions.updateEvent(form.event.id, input)
          : await actions.createEvent(input, options);
        if (!result.ok) await refresh(); // the event may be saved even without its reminders
        return result;
      }}
      onSaved={(result) => onSaved(result, !form.event)}
      onClose={onClose}
      onOpenDuplicate={onOpenDuplicate}
    />
  );
}
