import { RemindersScreen } from '@/components/RemindersScreen';
import { DEFAULT_SETTINGS } from '@/lib/domain/reminders';
import { listUpcoming } from '@/lib/server/reminders';
import { currentStore } from '@/lib/server/supabase';
import { saveTiming, setReminderOn, snoozeReminder } from './actions';

export default async function RemindersPage() {
  const store = await currentStore();
  const now = new Date();
  const [reminders, settings] = await Promise.all([listUpcoming(store, now), store.getSettings()]);
  const current = settings ?? DEFAULT_SETTINGS;
  return (
    <RemindersScreen
      reminders={reminders}
      now={now.toISOString()}
      userTz={current.timezone}
      sendTime={current.sendTime}
      offsets={current.offsets}
      setOn={setReminderOn}
      snooze={snoozeReminder}
      saveTiming={saveTiming}
    />
  );
}
