import type { ReminderDiff } from '@/lib/domain/reminders';
import type { EventRecord } from '@/lib/domain/types';
import type { AdminStore, ReminderRow, Store, UserSettings } from './store';

/** In-memory version of the Supabase stores, used by practice mode and tests. */
export class MemoryDb {
  events = new Map<string, EventRecord & { userId: string; deletedAt: Date | null }>();
  reminders: ReminderRow[] = [];
  settings = new Map<string, UserSettings>();

  forUser(userId: string): Store {
    const own = (id: string) => {
      const e = this.events.get(id);
      return e && e.userId === userId ? e : null;
    };
    const publicEvent = ({ userId: _u, deletedAt: _d, ...e }: EventRecord & { userId: string; deletedAt: Date | null }) =>
      structuredClone(e);
    const mine = () => this.reminders.filter((r) => r.userId === userId && !!own(r.eventId));

    return {
      listEvents: async () =>
        [...this.events.values()].filter((e) => e.userId === userId && !e.deletedAt).map(publicEvent),
      getEvent: async (id) => {
        const e = own(id);
        return e && !e.deletedAt ? publicEvent(e) : null;
      },
      insertEvent: async (event) => {
        if (this.events.has(event.id)) return false;
        this.events.set(event.id, { ...structuredClone(event), userId, deletedAt: null });
        return true;
      },
      updateEvent: async (id, patch) => {
        const e = own(id);
        if (e) Object.assign(e, structuredClone(patch));
      },
      softDelete: async (id, at) => {
        const e = own(id);
        if (e) e.deletedAt = at;
      },
      restore: async (id) => {
        const e = own(id);
        if (e) e.deletedAt = null;
      },
      listReminders: async (eventId) => mine().filter((r) => r.eventId === eventId).map((r) => ({ ...r })),
      listAllReminders: async () => mine().filter((r) => !own(r.eventId)!.deletedAt).map((r) => ({ ...r })),
      setReminderState: async (id, state) => {
        const r = mine().find((x) => x.id === id);
        if (r && ['scheduled', 'off', 'cancelled'].includes(r.state)) {
          Object.assign(r, { state, attempts: 0, lastError: null, acknowledgedAt: null });
        }
      },
      listProblemReminders: async () =>
        mine()
          .filter((r) => !r.acknowledgedAt && !own(r.eventId)!.deletedAt)
          .filter((r) => r.state === 'missed' || (r.state === 'scheduled' && r.lastError !== null))
          .map((r) => ({ ...r })),
      acknowledgeReminders: async (ids, at) => {
        for (const r of mine()) if (ids.includes(r.id)) r.acknowledgedAt = at;
      },
      applyReminderDiff: async (eventId, diff: ReminderDiff) => {
        if (!own(eventId)) return;
        for (const p of diff.insert) {
          if (this.reminders.some((r) => r.eventId === eventId && r.key === p.key)) continue;
          this.reminders.push({
            ...p, id: globalThis.crypto.randomUUID(), userId, eventId,
            state: 'scheduled', attempts: 0, lastError: null, sentAt: null, acknowledgedAt: null,
          });
        }
        for (const r of this.reminders.filter((x) => x.eventId === eventId)) {
          if (diff.revive.includes(r.id) && r.state === 'cancelled') {
            Object.assign(r, { state: 'scheduled', attempts: 0, lastError: null, acknowledgedAt: null });
          }
          if (diff.cancel.includes(r.id) && r.state === 'scheduled') r.state = 'cancelled';
          const moved = diff.reschedule.find((m) => m.id === r.id);
          if (moved && (r.state === 'scheduled' || r.state === 'off')) r.remindAt = moved.remindAt;
        }
      },
      getSettings: async () => structuredClone(this.settings.get(userId) ?? null),
      saveSettings: async (s) => {
        this.settings.set(userId, structuredClone(s));
      },
      setEmailsOn: async (on) => {
        const s = this.settings.get(userId);
        if (s) s.emailsOn = on;
      },
    };
  }

  admin(): AdminStore {
    const row = (id: string) => this.reminders.find((r) => r.id === id);
    return {
      forUser: (userId) => this.forUser(userId),
      emailOf: async (userId) => `${userId}@example.com`,
      claimDue: async (now, limit) => {
        const due = this.reminders
          .filter((r) => !this.events.get(r.eventId)?.deletedAt)
          .filter((r) => r.state === 'scheduled' && r.remindAt <= now)
          .sort((a, b) => a.remindAt.getTime() - b.remindAt.getTime())
          .slice(0, limit);
        for (const r of due) r.state = 'sending';
        return due.map((r) => ({ ...r }));
      },
      getReminder: async (id) => {
        const r = row(id);
        return r ? { ...r } : null;
      },
      markSent: async (id, at) => {
        Object.assign(row(id)!, { state: 'sent', sentAt: at, lastError: null });
      },
      markRetry: async (id, error) => {
        const r = row(id)!;
        Object.assign(r, { state: 'scheduled', lastError: error, attempts: r.attempts + 1 });
      },
      defer: async (id, remindAt) => {
        Object.assign(row(id)!, { state: 'scheduled', remindAt });
      },
      markState: async (id, state) => {
        row(id)!.state = state;
        if (state === 'missed') row(id)!.acknowledgedAt = null;
      },
      lastSentAt: async (eventId) => {
        const sent = this.reminders.filter((r) => r.eventId === eventId && r.sentAt).map((r) => r.sentAt!.getTime());
        return sent.length ? new Date(Math.max(...sent)) : null;
      },
      touchTimer: async (now) => {
        for (const s of this.settings.values()) s.lastTimerRun = now;
      },
      purgeDeleted: async (before) => {
        for (const [id, e] of this.events) {
          if (e.deletedAt && e.deletedAt < before) {
            this.events.delete(id);
            this.reminders = this.reminders.filter((r) => r.eventId !== id);
          }
        }
      },
      findUserByFeedToken: async (token) =>
        [...this.settings].find(([, s]) => s.feedToken === token)?.[0] ?? null,
    };
  }
}
