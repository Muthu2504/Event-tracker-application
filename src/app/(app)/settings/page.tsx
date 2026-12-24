import type { Metadata } from 'next';
import { signOut } from '@/app/login/actions';
import { SettingsScreen } from '@/components/SettingsScreen';
import { isPractice } from '@/lib/server/practice';
import { currentStore, requireUser } from '@/lib/server/supabase';
import { deleteAccount, downloadEvents, regenerateFeedToken, saveName, sendTestEmail, setEmailsOn, updateSettings } from './actions';

export const metadata: Metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const store = await currentStore();
  const [user, settings] = await Promise.all([requireUser(), store.getSettings()]);
  if (!settings) return <p className="page quiet" aria-busy="true">Setting things up…</p>;
  return (
    <SettingsScreen
      settings={{ timezone: settings.timezone, sendTime: settings.sendTime, offsets: settings.offsets }}
      emailsOn={settings.emailsOn ?? true}
      feedToken={settings.feedToken}
      appUrl={process.env.APP_URL ?? null}
      account={{ email: isPractice() ? null : user.email, name: user.name }}
      actions={{ updateSettings, setEmailsOn, sendTestEmail, saveName, regenerateFeedToken, signOut, downloadEvents, deleteAccount }}
    />
  );
}
