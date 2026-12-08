import { Nav } from '@/components/Nav';
import { FirstRun } from '@/components/FirstRun';
import { isPractice } from '@/lib/server/practice';
import { currentStore } from '@/lib/server/supabase';
import { loadSettings } from './settings/actions';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const settings = await (await currentStore()).getSettings();
  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <Nav />
      <main id="main" className="content">
        {isPractice() && (
          <p className="practice">Practice mode: sample events saved on this computer. No emails are sent.</p>
        )}
        {!settings && <FirstRun loadSettings={loadSettings} />}
        {children}
      </main>
    </div>
  );
}
