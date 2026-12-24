'use client';

import { CalendarClock, Check, CircleAlert, Mail, RotateCw } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useRef, useState } from 'react';
import { clockText, dayText, daysUntil } from '@/lib/domain/journey';
import type { PastReminder, UpcomingReminder } from '@/lib/server/reminders';
import { KIND_DATE } from './events/labels';
import { Empty } from './ui/Empty';
import { InlineError } from './ui/InlineError';
import { Switch } from './ui/Switch';

const TABS = [['coming', 'Coming up'], ['past', 'Past']] as const;

/** Every reminder email: the ones to come, each with its own switch, and the ones that had their turn. */
export function ActivityScreen({ coming: first, past, now: nowIso, userTz, emailsOn, practice, setReminderOn }: {
  coming: UpcomingReminder[];
  past: PastReminder[];
  now: string;
  userTz: string;
  emailsOn: boolean;
  practice: boolean;
  setReminderOn: (id: string, on: boolean) => Promise<{ ok: boolean; message: string }>;
}) {
  const now = new Date(nowIso);
  const router = useRouter();
  const tabs = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<'coming' | 'past'>('coming');
  // Kept here, so one that was switched off stays in its place and can be switched on again.
  const [coming, setComing] = useState(first);
  const [failed, setFailed] = useState<{ id: string; text: string; again?: () => void } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function toggle(id: string, on: boolean) {
    const show = (value: boolean) => setComing((list) => list.map((r) => (r.id === id ? { ...r, on: value } : r)));
    setFailed(null);
    setBusy(id);
    show(on);
    const result = await setReminderOn(id, on).catch(() => null);
    setBusy(null);
    if (result?.ok) return;
    show(!on);
    setFailed({ id, text: result?.message ?? 'Couldn’t save this.', again: result ? undefined : () => void toggle(id, on) });
  }

  const dayOf = (iso: string) => {
    const days = daysUntil(new Date(iso), now, userTz);
    return days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : days === -1 ? 'Yesterday' : dayText(new Date(iso), userTz, now);
  };
  const byDay = <T,>(list: T[], at: (r: T) => string) => {
    const groups = new Map<string, T[]>();
    for (const r of list) groups.set(dayOf(at(r)), [...(groups.get(dayOf(at(r))) ?? []), r]);
    return [...groups];
  };
  const about = (r: { kind: PastReminder['kind']; deadlineAt: string }) => `${KIND_DATE[r.kind]} ${dayText(new Date(r.deadlineAt), userTz, now)}`;

  return (
    <div className="page set">
      <h1>Activity</h1>
      <div ref={tabs} className="seg set-tabs" role="group" aria-label="Reminder emails">
        {TABS.map(([key, text]) => <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>{text}</button>)}
      </div>

      {tab === 'coming' && (practice ? coming.length > 0 : !emailsOn) && (
        <p className="act-note">
          {practice ? 'Practice mode: this is the plan, but no emails are sent.' : <>Reminder emails are off, so none of these will be sent. <Link href="/settings">Turn them on in Settings</Link></>}
        </p>
      )}

      {tab === 'coming' ? (coming.length ? byDay(coming, (r) => r.remindAt).map(([day, list]) => (
        <section key={day} className="act-day" aria-label={day}>
          <h2>{day}</h2>
          {list.map((r) => {
            const late = new Date(r.remindAt) <= now;
            return (
              <Fragment key={r.id}>
                <div className="opt act" data-off={!r.on || !emailsOn || undefined}>
                  <time dateTime={r.remindAt}>{late ? 'Due now' : clockText(new Date(r.remindAt), userTz)}</time>
                  <Link href={`/events/${r.eventId}`}><b>{r.title}</b><small>{about(r)}</small>
                    {r.retrying && <small className="act-state"><RotateCw size={15} aria-hidden /> Didn’t send the first time. Trying again.</small>}
                  </Link>
                  <Switch on={r.on} label={`Email about ${r.title}, ${about(r)}`} disabled={busy === r.id || !emailsOn} onChange={(on) => void toggle(r.id, on)} />
                </div>
                {failed?.id === r.id && <InlineError text={failed.text} again={failed.again} onClose={() => setFailed(null)} />}
              </Fragment>
            );
          })}
        </section>
      )) : (
        <Empty icon={CalendarClock} title="No reminders planned" action={{ label: 'Add event', onClick: () => router.push('/?add=1'), main: true }}>
          Add an event with a date and we’ll plan its emails.
        </Empty>
      )) : past.length ? byDay(past, (r) => r.at).map(([day, list]) => (
        <section key={day} className="act-day" aria-label={day}>
          <h2>{day}</h2>
          {list.map((r) => (
            <div key={r.id} className="opt act">
              <time dateTime={r.at}>{clockText(new Date(r.at), userTz)}</time>
              <Link href={`/events/${r.eventId}`}><b>{r.title}</b><small>{about(r)}</small></Link>
              <span className="act-state" data-bad={!r.sent || undefined}>
                {r.sent ? <><Check size={16} aria-hidden /> Sent</> : <><CircleAlert size={16} aria-hidden /> Not sent in time</>}
              </span>
            </div>
          ))}
        </section>
      )) : (
        <Empty icon={Mail} title="No emails sent yet" action={coming.length ? { label: 'See what’s coming up', onClick: () => {
          setTab('coming');
          tabs.current?.querySelector('button')?.focus(); // this button is about to go
        } } : undefined}>
          {practice ? 'Practice mode sends no emails, so this stays empty.' : 'After a reminder goes out, you’ll find it here.'}
        </Empty>
      )}
    </div>
  );
}
