import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { isAllowed } from './auth';
import { env } from './env';
import { isPractice, openPracticeDb, PRACTICE_USER } from './practice';
import { supabaseAdminStore, supabaseStore } from './supabase-store';

/** Acts as the signed-in user; row level security applies. */
export async function userClient() {
  const jar = await cookies();
  return createServerClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) jar.set(name, value, options);
        } catch {
          // Server Components cannot set cookies; the proxy refreshes the session.
        }
      },
    },
  });
}

/** Skips row level security. For the timer, email links and the calendar feed only. */
export function adminClient() {
  return createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('SUPABASE_SECRET_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export const adminStore = () => (isPractice() ? openPracticeDb().admin() : supabaseAdminStore(adminClient()));

export async function requireUser(): Promise<{ id: string; email: string }> {
  if (isPractice()) return { id: PRACTICE_USER, email: 'practice@this-computer' };
  const client = await userClient();
  const { data } = await client.auth.getUser();
  const user = data.user;
  if (!user?.email || !isAllowed(user.email)) redirect('/login');
  return { id: user.id, email: user.email };
}

/** The signed-in user's store, for server actions and pages. */
export async function currentStore() {
  const user = await requireUser();
  if (isPractice()) return openPracticeDb().forUser(user.id);
  return supabaseStore(await userClient(), user.id);
}
