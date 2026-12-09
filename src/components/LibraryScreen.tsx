import { Library } from '@/components/events/Library';
import { DEFAULT_SETTINGS } from '@/lib/domain/reminders';
import { getWarning } from '@/lib/server/dispatch';
import { isPractice } from '@/lib/server/practice';
import { currentStore } from '@/lib/server/supabase';
import * as actions from '@/app/(app)/events/actions';
import * as reminderActions from '@/app/(app)/reminders/actions';

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Loads what the Events and Calendar pages share. */
export async function LibraryScreen({ searchParams, view }: { searchParams: SearchParams; view: 'list' | 'calendar' }) {
  const params = await searchParams;
  const store = await currentStore();
  const now = new Date();
  const [events, settings, warning] = await Promise.all([
    store.listEvents(),
    store.getSettings(),
    isPractice() ? null : getWarning(store, now),
  ]);
  const initialSearch = new URLSearchParams(
    Object.entries(params).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  ).toString();

  return (
    <Library
      view={view}
      events={events}
      userTz={settings?.timezone ?? DEFAULT_SETTINGS.timezone}
      now={now.toISOString()}
      warning={warning}
      initialSearch={initialSearch}
      actions={{
        createEvent: actions.createEvent,
        updateEvent: actions.updateEvent,
        setStatus: actions.setStatus,
        setReminderEnabled: actions.setReminderEnabled,
        addReminder: reminderActions.addReminder,
        setReminderOn: reminderActions.setReminderOn,
        deleteEvent: actions.deleteEvent,
        restoreEvent: actions.restoreEvent,
        listEvents: actions.listEvents,
        listReminders: actions.listReminders,
        dismissWarning: actions.dismissWarning,
      }}
    />
  );
}
