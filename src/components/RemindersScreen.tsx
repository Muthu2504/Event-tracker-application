'use client';

import { ArrowUpRight, Bell, Mail, X } from 'lucide-react';
import { DateTime } from 'luxon';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { Dialog } from '@/components/ui/Dialog';
import { Toast } from '@/components/ui/Toast';
import { MenuSelect } from '@/components/ui/MenuSelect';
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

const timeText = (t: string) => DateTime.fromFormat(t, 'HH:mm').setLocale('en-US').toFormat('h:mm a');

/** Every half hour from 5 AM to 11 PM, and the time already set if it falls between. */
const sendTimes = (current: string) => {
  const slots = Array.from({ length: 37 }, (_, i) => {
    const minutes = 5 * 60 + i * 30;
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  });
  return (slots.includes(current) ? slots : [...slots, current].sort()).map((value) => ({ value, text: timeText(value) }));
};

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
  const [message, setMessage] = useState<{ text: string; undo?: () => void } | null>(null);
  useEffect(() => setItems(deadlines), [deadlines]);

  const same = (a: Deadline, b: Deadline) => a.eventId === b.eventId && a.kind === b.kind;

  /** Takes it off the page at once; the toast can put it back where it was. */
  async function change(d: Deadline, on: boolean, restore: Deadline[]) {
    try {
      const result = await setEnabled(d.eventId, d.kind, on);
      if (!result.ok) {
        setItems(restore);
        setMessage({ text: result.message ?? "Couldn't change that. Try again." });
      }
    } catch {
      setItems(restore);
      setMessage({ text: "Couldn't change that. Try again." });
    }
    router.refresh();
  }
  function remove(d: Deadline) {
    const before = items;
    setItems(items.filter((x) => !same(x, d)));
    setMessage({
      text: `Reminders removed for ${d.title}.`,
      undo: () => {
        setItems(before);
        setMessage(null);
        void change(d, true, items.filter((x) => !same(x, d)));
      },
    });
    void change(d, false, before);
  }

  const shown = all ? items : items.slice(0, VISIBLE);

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="h1">Reminders</h1>
          <p className="muted">Pinned emails you before these dates. Remove one to stop its emails.</p>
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
                <li key={`${d.eventId}:${d.kind}`} className="rem">
                  <div className="rem-when"><b>{at.toFormat('LLL d')}</b><small>{at.toFormat('ccc')}</small></div>
                  <div className="rem-what">
                    <span className="rem-title">{d.title}</span>
                    <small>{`${WHAT[d.kind][1]} · ${LEFT(days)}`}</small>
                  </div>
                  {/* Icons only, and only when you point at the row (always there on touch). */}
                  <div className="rem-actions">
                    <button type="button" className="btn ghost icon sm rem-remove" onClick={() => remove(d)}
                      aria-label={`Remove reminders for ${d.title}, ${WHAT[d.kind][0].toLowerCase()}`} data-tip="Remove from reminders">
                      <X size={18} aria-hidden />
                    </button>
                    <Link className="btn ghost icon sm rem-open" href={`/?event=${d.eventId}`} aria-label={`Open ${d.title}`} data-tip="Open event">
                      <ArrowUpRight size={18} aria-hidden />
                    </Link>
                  </div>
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
        <Timing sendTime={sendTime} offsets={offsets} save={saveTiming} notify={(text) => setMessage({ text })}
          onSaved={() => { setEditing(false); router.refresh(); }} onClose={() => setEditing(false)} />
      )}
      {/* A toast, so a message never pushes the list down. */}
      <div className="toast-area" aria-live="polite">
        {message && (
          <Toast key={message.text} message={message.text} seconds={message.undo ? 8 : 5} onClose={() => setMessage(null)}
            action={message.undo ? { label: 'Undo', run: message.undo } : undefined} />
        )}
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
    <Dialog title="Email reminders" variant="panel" onClose={onClose} footer={
      <div className="dialog-foot">
        <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
        <button type="submit" form="timing-form" className="btn primary" disabled={!dirty || busy}>Save changes</button>
      </div>
    }>
      <form id="timing-form" className="form timing" onSubmit={submit}>
        <p className="timing-lead">Choose how early Pinned emails you before each deadline.</p>
        {REMINDER_KINDS.map((kind) => {
          const options = [...new Set([...USUAL, ...days[kind]])].sort((a, b) => b - a);
          return (
            <ChipGroup key={kind} label={`Before ${WHAT[kind][0].toLowerCase()}`} max={MAX_PER_KIND}
              options={options.map((n) => [String(n), dayText(n)])} value={days[kind].map(String)}
              onChange={(v) => setDays({ ...days, [kind]: v.map(Number) })} />
          );
        })}
        <div className="timing-time">
          <p className="timing-label">Send at</p>
          <MenuSelect menuLabel="Send at" buttonLabel={`Send at: ${timeText(time)}`} value={time}
            options={() => sendTimes(sendTime)} onChange={setTime}>
            {timeText(time)}
          </MenuSelect>
        </div>
      </form>
    </Dialog>
  );
}
