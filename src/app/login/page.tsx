import type { Metadata } from 'next';
import { Logo } from '@/components/Logo';
import { LoginForm } from '@/components/LoginForm';
import { isPractice } from '@/lib/server/practice';
import { confirmCode, requestCode } from './actions';

export const metadata: Metadata = { title: 'Log in' };
export const dynamic = 'force-dynamic';

export default function LoginPage() {
  return (
    <main className="centered">
      <div className="login">
        <p className="brand"><Logo /></p>
        <h1>Know what’s next, before it’s gone</h1>
        {isPractice() && <p className="quiet">Practice mode: any email works, and any six digits.</p>}
        <LoginForm requestCode={requestCode} confirmCode={confirmCode} />
      </div>
    </main>
  );
}
