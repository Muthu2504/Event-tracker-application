import { SettingsForm } from '@/components/SettingsForm';
import { DEFAULT_SETTINGS } from '@/lib/domain/reminders';
import { currentStore } from '@/lib/server/supabase';
import { signOut } from '@/app/login/actions';
import { regenerateFeedToken, updateSettings } from './actions';

export default async function SettingsPage() {
  const settings = await (await currentStore()).getSettings();
  return (
    <>
      <header className="page-head">
        <h1 className="h1">Settings</h1>
      </header>
      {settings ? (
        <SettingsForm
          timezone={settings.timezone}
          sendTime={settings.sendTime}
          offsets={settings.offsets ?? DEFAULT_SETTINGS.offsets}
          feedToken={settings.feedToken}
          appUrl={process.env.APP_URL ?? null}
          updateSettings={updateSettings}
          regenerateFeedToken={regenerateFeedToken}
          signOut={signOut}
        />
      ) : (
        <p className="muted" aria-busy="true">Setting things up…</p>
      )}
    </>
  );
}
