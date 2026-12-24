import type { SupabaseClient } from '@supabase/supabase-js';
import {
  eventFromRow, eventToRow, reminderFromRow, reminderToRow, settingsFromRow, settingsToRow,
} from './rows';
import type { AdminStore, Store } from './store';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function unwrap<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data;
}

/**
 * One user's data. Every query filters on user_id so it is also safe with the
 * secret-key client, which skips row level security.
 */
export function supabaseStore(db: SupabaseClient, userId: string): Store {
  const events = () => db.from('events');
  const reminders = () => db.from('reminders');

  return {
    async listEvents() {
      const rows = unwrap(await events().select('*').eq('user_id', userId).is('deleted_at', null));
      return (rows ?? []).map(eventFromRow);
    },
    async getEvent(id) {
      if (!UUID.test(id)) return null;
      const row = unwrap(
        await events().select('*').eq('user_id', userId).eq('id', id).is('deleted_at', null).maybeSingle(),
      );
      return row ? eventFromRow(row) : null;
    },
    async insertEvent(event) {
      const { error } = await events().insert({ ...eventToRow(event), user_id: userId });
      if (error?.code === '23505') return false; // the id already exists
      if (error) throw new Error(error.message);
      return true;
    },
    async updateEvent(id, patch) {
      unwrap(
        await events()
          .update({ ...eventToRow(patch), updated_at: new Date().toISOString() })
          .eq('user_id', userId).eq('id', id),
      );
    },
    async softDelete(id, at) {
      unwrap(await events().update({ deleted_at: at.toISOString() }).eq('user_id', userId).eq('id', id));
    },
    async restore(id) {
      unwrap(await events().update({ deleted_at: null }).eq('user_id', userId).eq('id', id));
    },
    async listReminders(eventId) {
      const rows = unwrap(
        await reminders().select('*').eq('user_id', userId).eq('event_id', eventId).order('remind_at'),
      );
      return (rows ?? []).map(reminderFromRow);
    },
    async listAllReminders() {
      const rows = unwrap(
        await reminders()
          .select('*, events!inner(deleted_at)')
          .eq('user_id', userId)
          .is('events.deleted_at', null)
          .order('remind_at'),
      );
      return (rows ?? []).map(reminderFromRow);
    },
    async setReminderState(id, state) {
      unwrap(
        await reminders()
          .update({ state, attempts: 0, last_error: null, acknowledged_at: null })
          .eq('user_id', userId)
          .eq('id', id)
          .in('state', ['scheduled', 'off', 'cancelled']),
      );
    },
    async listProblemReminders() {
      const rows = unwrap(
        await reminders()
          .select('*, events!inner(deleted_at)')
          .eq('user_id', userId)
          .is('acknowledged_at', null)
          .is('events.deleted_at', null)
          .or('state.eq.missed,and(state.eq.scheduled,last_error.not.is.null)'),
      );
      return (rows ?? []).map(reminderFromRow);
    },
    async acknowledgeReminders(ids, at) {
      if (ids.length === 0) return;
      unwrap(await reminders().update({ acknowledged_at: at.toISOString() }).eq('user_id', userId).in('id', ids));
    },
    async applyReminderDiff(eventId, diff) {
      if (diff.insert.length) {
        unwrap(
          await reminders().upsert(
            diff.insert.map((p) => reminderToRow(p, eventId, userId)),
            { onConflict: 'event_id,key', ignoreDuplicates: true },
          ),
        );
      }
      // Each update checks the current state, so a send in progress is never overwritten.
      if (diff.revive.length) {
        unwrap(
          await reminders()
            .update({ state: 'scheduled', attempts: 0, last_error: null, acknowledged_at: null })
            .eq('user_id', userId).eq('state', 'cancelled').in('id', diff.revive),
        );
      }
      if (diff.cancel.length) {
        unwrap(
          await reminders().update({ state: 'cancelled' })
            .eq('user_id', userId).eq('state', 'scheduled').in('id', diff.cancel),
        );
      }
      for (const move of diff.reschedule) {
        unwrap(
          await reminders().update({ remind_at: move.remindAt.toISOString() })
            .eq('user_id', userId).in('state', ['scheduled', 'off']).eq('id', move.id),
        );
      }
    },
    async getSettings() {
      const row = unwrap(await db.from('settings').select('*').eq('user_id', userId).maybeSingle());
      return row ? settingsFromRow(row) : null;
    },
    async saveSettings(settings) {
      unwrap(await db.from('settings').upsert({ ...settingsToRow(settings), user_id: userId }));
    },
    async setEmailsOn(on) {
      unwrap(await db.from('settings').update({ emails_on: on }).eq('user_id', userId));
    },
  };
}

/** Needs the secret-key client. */
export function supabaseAdminStore(db: SupabaseClient): AdminStore {
  const reminders = () => db.from('reminders');
  const patch = async (id: string, values: Record<string, unknown>) => {
    unwrap(await reminders().update(values).eq('id', id));
  };

  return {
    forUser: (userId) => supabaseStore(db, userId),
    async emailOf(userId) {
      const { data, error } = await db.auth.admin.getUserById(userId);
      if (error) throw new Error(error.message);
      return data.user?.email ?? null;
    },
    async claimDue(now, limit) {
      const rows = unwrap(await db.rpc('claim_due_reminders', { p_now: now.toISOString(), p_limit: limit }));
      return ((rows ?? []) as Record<string, unknown>[])
        .map(reminderFromRow)
        .sort((a, b) => a.remindAt.getTime() - b.remindAt.getTime());
    },
    async getReminder(id) {
      if (!UUID.test(id)) return null;
      const row = unwrap(await reminders().select('*').eq('id', id).maybeSingle());
      return row ? reminderFromRow(row) : null;
    },
    markSent: (id, at) => patch(id, { state: 'sent', sent_at: at.toISOString(), last_error: null }),
    async markRetry(id, error) {
      const row = unwrap(await reminders().select('attempts').eq('id', id).single());
      await patch(id, { state: 'scheduled', last_error: error, attempts: (row?.attempts ?? 0) + 1 });
    },
    defer: (id, remindAt) => patch(id, { state: 'scheduled', remind_at: remindAt.toISOString() }),
    // A final miss shows in the banner even if an earlier failure was dismissed.
    markState: (id, state) => patch(id, state === 'missed' ? { state, acknowledged_at: null } : { state }),
    async lastSentAt(eventId) {
      const row = unwrap(
        await reminders().select('sent_at').eq('event_id', eventId).not('sent_at', 'is', null)
          .order('sent_at', { ascending: false }).limit(1).maybeSingle(),
      );
      return row ? new Date(row.sent_at) : null;
    },
    async touchTimer(now) {
      unwrap(await db.from('settings').update({ last_timer_run: now.toISOString() }).not('user_id', 'is', null));
    },
    async purgeDeleted(before) {
      unwrap(await db.from('events').delete().lt('deleted_at', before.toISOString()));
    },
    async findUserByFeedToken(token) {
      const row = unwrap(await db.from('settings').select('user_id').eq('feed_token', token).maybeSingle());
      return row?.user_id ?? null;
    },
  };
}
