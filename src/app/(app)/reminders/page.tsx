import { RemindersScreen } from '@/components/RemindersScreen';
import { DEFAULT_SETTINGS } from '@/lib/domain/reminders';
import { listDeadlines } from '@/lib/server/reminders';
import { currentStore } from '@/lib/server/supabase';
import { saveTiming, setDeadlineReminders } from './actions';

export default async function RemindersPage() {
  const store = await currentStore();
  const now = new Date();
  const [deadlines, settings] = await Promise.all([listDeadlines(store, now), store.getSettings()]);
  const current = settings ?? DEFAULT_SETTINGS;
  return (
    <RemindersScreen
      deadlines={deadlines}
      now={now.toISOString()}
      userTz={current.timezone}
      sendTime={current.sendTime}
      offsets={current.offsets}
      setEnabled={setDeadlineReminders}
      saveTiming={saveTiming}
    />
  );
}
