import { Nav } from '@/components/Nav';
import { FirstRun } from '@/components/FirstRun';
import { isPractice } from '@/lib/server/practice';
import { signOut } from '@/app/login/actions';
import { currentStore, requireUser } from '@/lib/server/supabase';
import { loadSettings } from './settings/actions';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const settings = await (await currentStore()).getSettings();
  const { email, name } = await requireUser();
  const user = { email: isPractice() ? null : email, name };
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <Nav user={user} signOut={signOut} />
      <main id="main">
        {!settings && <FirstRun loadSettings={loadSettings} />}
        {children}
      </main>
    </>
  );
}
