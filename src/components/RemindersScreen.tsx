'use client';

import { Bell } from 'lucide-react';
import { DateTime } from 'luxon';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { Toast } from '@/components/ui/Toast';
import { TimeInput } from '@/components/ui/TimeInput';
import { REMINDER_KINDS, type ReminderKind } from '@/lib/domain/types';
import type { Outcome, UpcomingReminder } from '@/lib/server/reminders';

type Offsets = Record<ReminderKind, number[]>;

/** The days people usually pick; any other day already set is added to them. */
const USUAL = [14, 7, 3, 2, 1, 0];
const MAX_PER_KIND = 5;
const GROUPS = ['Today', 'Tomorrow', 'This week', 'Later'] as const;

const WHAT: Record<ReminderKind, [heading: string, phrase: string]> = {
  registration: ['Registration closes', 'Registration closes'],
  submission: ['Submission due', 'Submission due'],
  event_start: ['Event starts', 'Event starts'],
};

const dayText = (n: number) =>
  n === 0 ? 'Same day' : n === 7 ? '1 week' : n === 14 ? '2 weeks' : n === 1 ? '1 day' : `${n} days`;

const clock = (iso: string, zone: string) => DateTime.fromISO(iso, { zone }).setLocale('en-US');

function groupOf(remindAt: string, now: string, zone: string): (typeof GROUPS)[number] {
  const days = Math.round(clock(remindAt, zone).startOf('day').diff(clock(now, zone).startOf('day'), 'days').days);
  return days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : days <= 7 ? 'This week' : 'Later';
}

function phraseFor(r: UpcomingReminder, zone: string) {
  const days = Math.round(clock(r.deadlineAt, zone).startOf('day').diff(clock(r.remindAt, zone).startOf('day'), 'days').days);
  const when = days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
  return `${WHAT[r.kind][1]} ${when}`;
}

export function RemindersScreen({
  reminders, now, userTz, sendTime, offsets, setOn, snooze, saveTiming,
}: {
  reminders: UpcomingReminder[];
  now: string;
  userTz: string;
  sendTime: string;
  offsets: Offsets;
  setOn: (id: string, on: boolean) => Promise<Outcome>;
  snooze: (id: string) => Promise<Outcome>;
  saveTiming: (input: { sendTime: string; offsets: Offsets }) => Promise<{ ok: true } | { ok: false; errors: Record<string, string> }>;
}) {
  const router = useRouter();
  const [items, setItems] = useState(reminders);
  const [message, setMessage] = useState('');
  useEffect(() => setItems(reminders), [reminders]);

  async function act(id: string, run: () => Promise<Outcome>, local?: (items: UpcomingReminder[]) => UpcomingReminder[]) {
    const before = items;
    if (local) setItems(local(items));
    try {
      const result = await run();
      setMessage(result.message);
      if (!result.ok) setItems(before);
    } catch {
      setMessage("Couldn't do that. Try again.");
      setItems(before);
    }
    router.refresh();
  }

  const turn = (r: UpcomingReminder, on: boolean) =>
    act(r.id, () => setOn(r.id, on), (list) =>
      r.own && !on ? list.filter((x) => x.id !== r.id) : list.map((x) => (x.id === r.id ? { ...x, on } : x)));

  const shown = GROUPS.map((name) => [name, items.filter((r) => groupOf(r.remindAt, now, userTz) === name)] as const)
    .filter(([, list]) => list.length > 0);

  return (
    <>
      <header className="page-head">
        <h1 className="h1">Reminders</h1>
      </header>
      <div className="split">
        <div className="main-column">
          {shown.length === 0 ? (
            <div className="empty panel-box">
              <span className="empty-icon"><Bell size={24} aria-hidden /></span>
              <h2 className="empty-title">No reminders coming up</h2>
              <p className="muted">Add an event with a deadline and its reminders will show here.</p>
              <Link className="btn primary" href="/?add=1">Add an event</Link>
            </div>
          ) : (
            shown.map(([name, list]) => (
              <section key={name}>
                <h2 className="group-title">{name}</h2>
                <ul className="rem-panel">
                  {list.map((r) => (
                    <li key={r.id} className={`rem${r.on ? '' : ' off'}`}>
                      <div className="rem-when">
                        <b>{clock(r.remindAt, userTz).toFormat('h:mm a')}</b>
                        {(name === 'This week' || name === 'Later') && <small>{clock(r.remindAt, userTz).toFormat('ccc, LLL d')}</small>}
                      </div>
                      <div className="rem-what">
                        <Link href={`/?event=${r.eventId}`}>{r.title}</Link>
                        <small>
                          {phraseFor(r, userTz)}
                          {r.own && <> · <span className="rem-tag">{r.snoozed ? 'Snoozed' : 'Added by you'}</span></>}
                        </small>
                      </div>
                      <div className="rem-actions">
                        {!r.on && <span className="rem-off">Off</span>}
                        {r.on && (
                          <button type="button" className="btn secondary sm" onClick={() => act(r.id, () => snooze(r.id))}>Snooze</button>
                        )}
                        <button type="button" className="btn ghost sm" onClick={() => turn(r, !r.on)}>
                          {!r.on ? 'Turn on' : r.own ? 'Remove' : 'Turn off'}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
        <Timing sendTime={sendTime} offsets={offsets} save={saveTiming} notify={setMessage} onSaved={() => router.refresh()} />
      </div>
      {/* A toast, so a message never pushes the list down. */}
      <div className="toast-area" aria-live="polite">
        {message && <Toast key={message} message={message} seconds={5} onClose={() => setMessage('')} />}
      </div>
    </>
  );
}

function Timing({
  sendTime, offsets, save, notify, onSaved,
}: {
  sendTime: string;
  offsets: Offsets;
  save: (input: { sendTime: string; offsets: Offsets }) => Promise<{ ok: true } | { ok: false; errors: Record<string, string> }>;
  notify: (message: string) => void;
  onSaved: () => void;
}) {
  const [days, setDays] = useState(offsets);
  const [time, setTime] = useState(sendTime);
  const [busy, setBusy] = useState(false);
  const sorted = (list: number[]) => [...list].sort((a, b) => b - a);
  const dirty = time !== sendTime || REMINDER_KINDS.some((k) => sorted(days[k]).join() !== sorted(offsets[k]).join());

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const result = await save({ sendTime: time, offsets: Object.fromEntries(REMINDER_KINDS.map((k) => [k, sorted(days[k])])) as Offsets });
      notify(result.ok ? 'Saved. Upcoming reminders now follow this.' : Object.values(result.errors)[0]);
      if (result.ok) onSaved();
    } catch {
      notify("Couldn't save. Try again.");
    }
    setBusy(false);
  }

  return (
    <aside className="side-detail" aria-label="When to remind me">
      <form className="form timing" onSubmit={submit}>
        <div>
          <h2 className="h2">When to remind me</h2>
          <p className="muted">By email, before each date.</p>
        </div>
        {REMINDER_KINDS.map((kind) => {
          const options = [...new Set([...USUAL, ...days[kind]])].sort((a, b) => b - a);
          return (
            <ChipGroup key={kind} label={WHAT[kind][0]} max={MAX_PER_KIND}
              options={options.map((n) => [String(n), dayText(n)])} value={days[kind].map(String)}
              onChange={(v) => setDays({ ...days, [kind]: v.map(Number) })} />
          );
        })}
        <div className="field">
          <label htmlFor="send-at">Send at</label>
          <TimeInput id="send-at" value={time} onChange={setTime} />
        </div>
        <div>
          <button type="submit" className="btn primary" disabled={!dirty || busy || time === '' || time === 'invalid'}>Save changes</button>
        </div>
      </form>
    </aside>
  );
}
