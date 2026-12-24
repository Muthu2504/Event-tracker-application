import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/LoginForm';
import { LoginScene } from '@/components/LoginScene';
import { Logo } from '@/components/Logo';
import { openToAll, reasonFor, safeNext } from '@/lib/server/auth';
import { isPractice } from '@/lib/server/practice';
import { hasUser } from '@/lib/server/supabase';
import { confirmCode, requestCode, startGoogle } from './actions';

export const metadata: Metadata = { title: 'Log in' };
export const dynamic = 'force-dynamic';

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = safeNext(params.next);
  if (await hasUser().catch(() => false)) redirect(next);
  return (
    <main className="login-page">
      <div className="login-side">
        <p className="brand"><Logo /></p>
        <div className="login">
          <LoginForm requestCode={requestCode} confirmCode={confirmCode} startGoogle={startGoogle}
            note={reasonFor(params.why)} next={next} open={openToAll()} practice={isPractice()} />
        </div>
      </div>
      <LoginScene />
    </main>
  );
}
