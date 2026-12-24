import type { Metadata } from 'next';
import { setReminderOn } from '@/app/(app)/reminders/actions';
import { ActivityScreen } from '@/components/ActivityScreen';
import { DEFAULT_SETTINGS } from '@/lib/domain/reminders';
import { isPractice } from '@/lib/server/practice';
import { listPast, listUpcoming } from '@/lib/server/reminders';
import { currentStore } from '@/lib/server/supabase';

export const metadata: Metadata = { title: 'Activity' };

export default async function ActivityPage() {
  const store = await currentStore();
  const now = new Date();
  const [settings, coming, past] = await Promise.all([store.getSettings(), listUpcoming(store, now), listPast(store)]);
  return (
    <ActivityScreen coming={coming} past={past} now={now.toISOString()} userTz={settings?.timezone ?? DEFAULT_SETTINGS.timezone}
      emailsOn={settings?.emailsOn ?? true} practice={isPractice()} setReminderOn={setReminderOn} />
  );
}
