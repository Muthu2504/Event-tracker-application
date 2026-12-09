'use client';

import { Bell, BellOff, Mail } from 'lucide-react';
import { DateTime } from 'luxon';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { Dialog } from '@/components/ui/Dialog';
import { Toast } from '@/components/ui/Toast';
import { TimeInput } from '@/components/ui/TimeInput';
import { REMINDER_KINDS, type ReminderKind } from '@/lib/domain/types';
import type { Deadline } from '@/lib/server/reminders';

type Offsets = Record<ReminderKind, number[]>;

/** The days people usually pick; any other day already set is added to them. */
const USUAL = [7, 3, 2, 1, 0];
const MAX_PER_KIND = 5;
const VISIBLE = 6;

const WHAT: Record<ReminderKind, [heading: string, phrase: string]> = {
  registration: ['Registration closes', 'Registration closes'],
  submission: ['Submission due', 'Submission due'],
  event_start: ['Event starts', 'Event starts'],
};

const dayText = (n: number) =>
  n === 0 ? 'Same day' : n === 7 ? '1 week' : n === 14 ? '2 weeks' : n === 1 ? '1 day' : `${n} days`;

const SENTENCE: Record<ReminderKind, string> = {
  registration: 'registration closes', submission: 'a submission is due', event_start: 'an event starts',
};
const joined = (items: string[]) => items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
const readableTime = (t: string) => {
  const parsed = DateTime.fromFormat(t, 'HH:mm');
  return parsed.isValid ? parsed.setLocale('en-US').toFormat('h:mm a') : null;
};

/** The whole setup as one plain sentence, so nobody has to add the chips up. */
function sentenceOf(offsets: Offsets, time: string) {
  const parts = REMINDER_KINDS.flatMap((kind) => {
    const before = [...offsets[kind]].filter((n) => n > 0).sort((a, b) => b - a).map(dayText);
    const same = offsets[kind].includes(0);
    if (before.length === 0 && !same) return [];
    return [`${before.length ? `${joined(before)} before ` : 'on the day '}${SENTENCE[kind]}${before.length && same ? ', and on the day' : ''}`];
  });
  if (parts.length === 0) return "You won't get any reminder emails.";
  const at = readableTime(time);
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join('; ')}; and ${parts.at(-1)}`;
  return `You'll get an email${at ? ` at ${at}` : ''}, ${list}.`;
}

const clock = (iso: string, zone: string) => DateTime.fromISO(iso, { zone }).setLocale('en-US');

const LEFT = (days: number) => (days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : `${days} days left`);

export function RemindersScreen({
  deadlines, now, userTz, offsets, sendTime, setEnabled, saveTiming,
}: {
  deadlines: Deadline[];
  now: string;
  userTz: string;
  sendTime: string;
  offsets: Offsets;
  setEnabled: (eventId: string, kind: string, on: boolean) => Promise<{ ok: boolean; message?: string }>;
  saveTiming: (input: { sendTime: string; offsets: Offsets }) => Promise<{ ok: true } | { ok: false; errors: Record<string, string> }>;
}) {
  const router = useRouter();
  const [items, setItems] = useState(deadlines);
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => setItems(deadlines), [deadlines]);

  const same = (a: Deadline, b: Deadline) => a.eventId === b.eventId && a.kind === b.kind;
  async function toggle(d: Deadline) {
    const before = items;
    setItems(items.map((x) => (same(x, d) ? { ...x, on: !x.on } : x)));
    try {
      const result = await setEnabled(d.eventId, d.kind, !d.on);
      if (!result.ok) {
        setItems(before);
        setMessage(result.message ?? "Couldn't change that. Try again.");
      }
    } catch {
      setItems(before);
      setMessage("Couldn't change that. Try again.");
    }
    router.refresh();
  }

  const shown = all ? items : items.slice(0, VISIBLE);

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="h1">Reminders</h1>
          <p className="muted">Upcoming dates. The bell shows whether Pinned will email you about each.</p>
        </div>
        <button type="button" className="btn secondary" onClick={() => setEditing(true)}>
          <Mail size={18} aria-hidden /> Email settings
        </button>
      </header>
      <div className="rem-column">
        {items.length === 0 ? (
          <div className="empty panel-box">
            <span className="empty-icon"><Bell size={24} aria-hidden /></span>
            <h2 className="empty-title">No reminders coming up</h2>
            <p className="muted">Add an event with a deadline and its reminders will show here.</p>
            <Link className="btn primary" href="/?add=1">Add an event</Link>
          </div>
        ) : (
          <ul className="rem-panel">
            {shown.map((d) => {
              const at = clock(d.deadlineAt, userTz);
              const days = Math.round(at.startOf('day').diff(clock(now, userTz).startOf('day'), 'days').days);
              return (
                <li key={`${d.eventId}:${d.kind}`} className={`rem${d.on ? '' : ' off'}`}>
                  <div className="rem-when"><b>{at.toFormat('LLL d')}</b><small>{at.toFormat('ccc')}</small></div>
                  <div className="rem-what">
                    <Link className="rem-link" href={`/?event=${d.eventId}`}>{d.title}</Link>
                    <small>{`${WHAT[d.kind][1]} · ${LEFT(days)}`}</small>
                  </div>
                  <button type="button" className="btn ghost sm rem-bell" aria-pressed={d.on}
                    aria-label={`Email reminders for ${d.title}, ${WHAT[d.kind][0].toLowerCase()}`} onClick={() => void toggle(d)}>
                    {d.on ? <Bell size={18} aria-hidden /> : <BellOff size={18} aria-hidden />}
                    <span>{d.on ? 'Email on' : 'Email off'}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {items.length > VISIBLE && !all && (
          <button type="button" className="btn ghost sm rem-more" onClick={() => setAll(true)}>{`Show all ${items.length}`}</button>
        )}
      </div>
      {editing && (
        <Timing sendTime={sendTime} offsets={offsets} save={saveTiming} notify={setMessage}
          onSaved={() => { setEditing(false); router.refresh(); }} onClose={() => setEditing(false)} />
      )}
      {/* A toast, so a message never pushes the list down. */}
      <div className="toast-area" aria-live="polite">
        {message && <Toast key={message} message={message} seconds={5} onClose={() => setMessage('')} />}
      </div>
    </>
  );
}

function Timing({
  sendTime, offsets, save, notify, onSaved, onClose,
}: {
  sendTime: string;
  offsets: Offsets;
  save: (input: { sendTime: string; offsets: Offsets }) => Promise<{ ok: true } | { ok: false; errors: Record<string, string> }>;
  notify: (message: string) => void;
  onSaved: () => void;
  onClose: () => void;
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
    <Dialog title="When to remind me" variant="panel" onClose={onClose}>
      <form className="form timing" onSubmit={submit}>
        <p className="muted">Pinned emails you before each deadline. Choose how early.</p>
        {REMINDER_KINDS.map((kind) => {
          const options = [...new Set([...USUAL, ...days[kind]])].sort((a, b) => b - a);
          return (
            <ChipGroup key={kind} label={`Before ${WHAT[kind][0].toLowerCase()}`} max={MAX_PER_KIND}
              options={options.map((n) => [String(n), dayText(n)])} value={days[kind].map(String)}
              onChange={(v) => setDays({ ...days, [kind]: v.map(Number) })} />
          );
        })}
        <div className="field">
          <label htmlFor="send-at">Send at</label>
          <TimeInput id="send-at" value={time} onChange={setTime} />
        </div>
        <p className="rem-preview" data-testid="rem-preview">{sentenceOf(days, time)}</p>
        <div className="row">
          <button type="submit" className="btn primary" disabled={!dirty || busy || time === '' || time === 'invalid'}>Save changes</button>
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Dialog>
  );
}
