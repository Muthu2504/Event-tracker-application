'use client';

import { Bell, Ellipsis } from 'lucide-react';
import { DateTime } from 'luxon';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { Dialog } from '@/components/ui/Dialog';
import { Toast } from '@/components/ui/Toast';
import { TimeInput } from '@/components/ui/TimeInput';
import { REMINDER_KINDS, type ReminderKind } from '@/lib/domain/types';
import type { Outcome, UpcomingReminder } from '@/lib/server/reminders';

type Offsets = Record<ReminderKind, number[]>;

/** The days people usually pick; any other day already set is added to them. */
const USUAL = [7, 3, 2, 1, 0];
const MAX_PER_KIND = 5;
const VISIBLE = 5;

const WHAT: Record<ReminderKind, [heading: string, phrase: string]> = {
  registration: ['Registration closes', 'Registration closes'],
  submission: ['Submission due', 'Submission due'],
  event_start: ['Event starts', 'Event starts'],
};

const SHORT: Record<ReminderKind, string> = { registration: 'Registration', submission: 'Submission', event_start: 'Event' };

const dayText = (n: number) =>
  n === 0 ? 'Same day' : n === 7 ? '1 week' : n === 14 ? '2 weeks' : n === 1 ? '1 day' : `${n} days`;

const summaryOf = (offsets: Offsets) =>
  REMINDER_KINDS.map((k) => `${SHORT[k]} ${offsets[k].length ? [...offsets[k]].sort((a, b) => b - a).map(dayText).join(', ') : 'off'}`).join(' · ');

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

/** Today and tomorrow in words; anything later as a date. */
function dayOf(remindAt: string, now: string, zone: string): [main: string, small?: string] {
  const at = clock(remindAt, zone);
  const days = Math.round(at.startOf('day').diff(clock(now, zone).startOf('day'), 'days').days);
  return days <= 0 ? ['Today'] : days === 1 ? ['Tomorrow'] : [at.toFormat('LLL d'), at.toFormat('ccc')];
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
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState(false);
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

  // One row per event, led by its next reminder (switched off or not, so it can come back).
  const rows = items.filter((r, i) => items.findIndex((x) => x.eventId === r.eventId) === i);
  const shown = all ? rows : rows.slice(0, VISIBLE);
  const pick = (run: () => void) => (e: React.MouseEvent) => {
    const menu = e.currentTarget.closest('details')!;
    menu.querySelector('summary')!.focus();
    menu.open = false;
    run();
  };

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="h1">Reminders</h1>
          <p className="muted">Pinned emails you before each deadline. Here&apos;s what is coming next.</p>
        </div>
      </header>
      <div className="rem-column">
        <p className="rem-summary muted">
          <span>{`Emails go out at ${clock(`2000-01-01T${sendTime}`, userTz).toFormat('h:mm a')}`}</span>
          <span>{summaryOf(offsets)}</span>
          <button type="button" className="btn secondary sm" onClick={() => setEditing(true)}>Change</button>
        </p>
        {rows.length === 0 ? (
          <div className="empty panel-box">
            <span className="empty-icon"><Bell size={24} aria-hidden /></span>
            <h2 className="empty-title">No reminders coming up</h2>
            <p className="muted">Add an event with a deadline and its reminders will show here.</p>
            <Link className="btn primary" href="/?add=1">Add an event</Link>
          </div>
        ) : (
          <ul className="rem-panel">
            {shown.map((r) => {
              const [main, small] = dayOf(r.remindAt, now, userTz);
              return (
                <li key={r.eventId} className={`rem${r.on ? '' : ' off'}`}>
                  <div className="rem-when"><b>{main}</b>{small && <small>{small}</small>}</div>
                  <div className="rem-what">
                    <Link href={`/?event=${r.eventId}`}>{r.title}</Link>
                    <small>
                      {phraseFor(r, userTz)}
                      {r.own && <> · <span className="rem-tag">{r.snoozed ? 'Snoozed' : 'Added by you'}</span></>}
                    </small>
                  </div>
                  {!r.on && <span className="rem-off">Off</span>}
                  <details className="menu">
                    <summary aria-label={`More actions for ${r.title}`} data-tip="More actions"><Ellipsis size={20} aria-hidden /></summary>
                    <div className="menu-list">
                      {r.on && <button type="button" onClick={pick(() => void act(r.id, () => snooze(r.id)))}>Snooze a day</button>}
                      <button type="button" onClick={pick(() => void turn(r, !r.on))}>
                        {!r.on ? 'Turn on' : r.own ? 'Remove' : 'Turn off'}
                      </button>
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
        {rows.length > VISIBLE && !all && (
          <button type="button" className="btn ghost sm rem-more" onClick={() => setAll(true)}>{`Show all ${rows.length}`}</button>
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
