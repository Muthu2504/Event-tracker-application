import { Logo } from '@/components/Logo';
import { LoginForm } from '@/components/LoginForm';
import { isPractice } from '@/lib/server/practice';
import { confirmCode, requestCode } from './actions';

export const dynamic = 'force-dynamic';

export default function LoginPage() {
  return (
    <main className="centered">
      <div className="panel-box login">
        <p className="brand"><Logo /></p>
        <h1 className="h1">Never miss a design event again.</h1>
        {isPractice() && <p className="practice">Practice mode: any email works, and any six digits.</p>}
        <LoginForm requestCode={requestCode} confirmCode={confirmCode} />
      </div>
    </main>
  );
}
