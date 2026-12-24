import type { EventActions } from '@/components/events/actions-type';
import * as events from '@/lib/server/events';
import * as reminders from '@/lib/server/reminders';
import { MemoryDb } from '@/lib/server/memory-store';

export const NOW = '2027-03-12T04:30:00.000Z';

/** The real event services over the memory store. */
export function harness() {
  const db = new MemoryDb();
  const store = db.forUser('u1');
  const at = () => new Date(NOW);
  const actions: EventActions = {
    createEvent: (input, options) => events.createEvent(store, input, options, at()),
    updateEvent: (id, input) => events.updateEvent(store, id, input, at()),
    setStatus: (id, status) => events.setStatus(store, id, status, at()),
    setReminderEnabled: (id, kind, on) => events.setReminderEnabled(store, id, kind, on, at()),
    addReminder: (id, input) => reminders.addReminder(store, id, input, at()),
    setReminderOn: (id, on) => reminders.setReminderOn(store, id, on, at()),
    savePlan: (id, steps) => events.savePlan(store, id, steps),
    deleteEvent: (id) => events.deleteEvent(store, id, at()),
    restoreEvent: (id) => events.restoreEvent(store, id, at()),
    readLink: async () => ({ ok: false }),
    readPoster: async () => ({ ok: false }),
    posters: 'off',
    listEvents: () => store.listEvents(),
    listReminders: (id) => store.listReminders(id),
    dismissWarning: async () => {},
  };
  return { db, store, actions };
}
