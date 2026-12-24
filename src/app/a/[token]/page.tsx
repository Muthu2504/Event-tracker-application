import { Link2Off } from 'lucide-react';
import Link from 'next/link';
import { StatusScreen } from '@/components/StatusScreen';
import { Logo } from '@/components/Logo';
import { ConfirmAction } from '@/components/ConfirmAction';
import { describeAction } from '@/lib/server/email-actions';
import { signingSecret } from '@/lib/server/practice';
import { adminStore } from '@/lib/server/supabase';
import { confirmEmailAction } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Reminder', robots: { index: false }, referrer: 'no-referrer' as const };

/** Opening this page changes nothing; only the button does. */
export default async function EmailActionPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const action = await describeAction(adminStore(), token, signingSecret(), new Date());

  if (!action) {
    return (
      <main className="centered">
        <div className="status-wrap">
          <p className="brand"><Logo /></p>
          <StatusScreen icon={Link2Off} title="This link has expired" action={{ label: 'Open Pinned', href: '/' }}>
            Links in reminder emails stop working after a while. Open Pinned to make the change there.
          </StatusScreen>
        </div>
      </main>
    );
  }

  return (
    <main className="centered">
      <div className="login">
        <p className="brand"><Logo /></p>
        <h1>{action.title}</h1>
        {action.possible ? (
          <ConfirmAction
            label={action.action === 'registered' ? 'I’ve registered' : 'Remind me tomorrow'}
            when={action.when} does={action.does}
            confirm={confirmEmailAction.bind(null, token)}
          />
        ) : (<>
          <div className="about"><p>{action.when}</p><p>{action.does}</p></div>
          <Link className="btn main" href="/">Open Pinned</Link>
        </>)}
      </div>
    </main>
  );
}
