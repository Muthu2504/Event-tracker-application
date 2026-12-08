import { Logo } from '@/components/Logo';
import { ConfirmAction } from '@/components/ConfirmAction';
import { describeAction } from '@/lib/server/email-actions';
import { signingSecret } from '@/lib/server/practice';
import { adminStore } from '@/lib/server/supabase';
import { confirmEmailAction } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false }, referrer: 'no-referrer' as const };

/** Opening this page changes nothing; only the button does. */
export default async function EmailActionPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const action = await describeAction(adminStore(), token, signingSecret(), new Date());

  return (
    <main className="centered">
      <div className="panel-box login">
        <p className="brand"><Logo /></p>
        {action ? (
          <>
            <h1 className="h2 wrap-anywhere">{action.title}</h1>
            <ConfirmAction
              label={action.action === 'registered' ? 'Mark as registered' : 'Snooze 1 day'}
              confirm={confirmEmailAction.bind(null, token)}
            />
          </>
        ) : (
          <h1 className="h2">This link has expired.</h1>
        )}
      </div>
    </main>
  );
}
