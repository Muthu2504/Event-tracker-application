import type { Metadata } from 'next';
import Link from 'next/link';
import { Logo } from '@/components/Logo';
import { isPractice } from '@/lib/server/practice';

export const metadata: Metadata = { title: 'Privacy' };
export const dynamic = 'force-dynamic';

export default function PrivacyPage() {
  return (
    <main className="page prose">
      <Link href="/" className="brand" aria-label="Pinned, home"><Logo /></Link>
      <h1>Privacy</h1>
      <p className="lede">What Pinned keeps, who else receives it, and how to take it away. There are no ads and no tracking.</p>
      {isPractice() && <p className="callout"><span>This is practice mode: your events are saved on this computer, and no emails are sent. The rest of this page is about Pinned with an account.</span></p>}

      <h2>What Pinned keeps</h2>
      <ul>
        <li><b>Your account:</b> your email address, and your name if you give one.</li>
        <li><b>Your events:</b> the details you save, your notes and plans, and when each reminder was sent.</li>
        <li><b>Your choices:</b> reminder days and time, and your time zone.</li>
        <li><b>On your device only:</b> light or dark mode, and an event you started adding but haven’t saved. A cookie keeps you logged in.</li>
      </ul>

      <h2>Who else receives it</h2>
      <dl>
        <div><dt>Supabase</dt><dd>Stores your account and events, and handles logging in.</dd></div>
        <div><dt>Resend</dt><dd>Sends the reminders. It receives your email address and what the email says.</dd></div>
        <div><dt>Google login</dt><dd>Only if you choose it. Google tells Pinned your name and email address.</dd></div>
        <div><dt>Google Gemini</dt><dd>Only when you add a poster or screenshot. It receives the picture. On Google’s free plan, Google may use pictures to improve its products, and people there may look at them. Don’t use a picture that shows anything private.</dd></div>
      </dl>
      <p>Messages you paste are read on your device. When you add a link, Pinned opens that page for you, so the site doesn’t see who you are.</p>
      <p>Anyone who has your private calendar address can see your events. You can replace it in Settings.</p>

      <h2>Taking it away</h2>
      <ul>
        <li><b>Download:</b> get all your events as a spreadsheet from Settings, Account.</li>
        <li><b>Delete an event:</b> it’s kept for about a day so you can undo, then erased.</li>
        <li><b>Delete your account:</b> this erases your account, events, notes and reminders at once. Backups can take a little longer to clear.</li>
      </ul>
      <p><Link className="text-btn" href="/settings">Open Settings</Link></p>
    </main>
  );
}
