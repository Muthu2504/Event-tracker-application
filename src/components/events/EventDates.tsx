'use client';

import { DateTime } from 'luxon';
import { useState } from 'react';
import { toInstant } from '@/lib/domain/dates';
import { clockText, dayText, nextStep } from '@/lib/domain/journey';
import { applies, deadlineOf, isPending, matters } from '@/lib/domain/reminders';
import { REMINDER_KINDS, type EventRecord, type ReminderKind } from '@/lib/domain/types';
import type { Outcome } from '@/lib/server/reminders';
import type { ReminderRow } from '@/lib/server/store';
import { Choices } from '@/components/ui/Choices';
import { DateInput } from '@/components/ui/DateInput';
import { Switch } from '@/components/ui/Switch';
import { KIND_DATE, KIND_LABEL, KIND_OF } from './labels';

const FIELD = { registration: 'registrationClose', submission: 'submissionDeadline', event_start: 'eventStart' } as const;
const isOwn = (key: string) => ['custom', 'snooze'].includes(key.split(':')[1]);

function AddReminder({ kinds, today, onAdd }: {
  kinds: ReminderKind[]; today: string; onAdd: (input: { kind: ReminderKind; at: string }) => Promise<Outcome>;
}) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ReminderKind>(kinds[0]);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('09:00');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(time);
  const chosen = kinds.includes(kind) ? kind : kinds[0];

  if (kinds.length === 0) return null;
  if (!open) return <button type="button" className="text-btn" onClick={() => setOpen(true)}>Add a reminder</button>;
  return (
    <fieldset className="add-reminder">
      <legend className="sr-only">Add a reminder</legend>
      {kinds.length > 1 && (
        <Choices label="Remind me before" joined value={chosen} options={kinds.map((k) => [k, KIND_LABEL[k]])} onChange={(v) => setKind(v as ReminderKind)} />
      )}
      <div className="field">
        <label htmlFor="rem-date">Date and time</label>
        <DateInput id="rem-date" label="Date and time" value={date} time={time} today={today} invalid={!!error} describedBy={error ? 'rem-error' : undefined}
          onChange={(d, t = '') => { setDate(d); setTime(t || '09:00'); setError(''); }} />
        {error && <p id="rem-error" className="error-text" role="alert">{error}</p>}
      </div>
      <div className="acts end">
        <button type="button" className="btn alt" onClick={() => { setOpen(false); setError(''); }}>Cancel</button>
        <button type="button" className="btn main" disabled={!valid || busy} onClick={async () => {
          setBusy(true);
          const result = await onAdd({ kind: chosen, at: `${date}T${time}` });
          setBusy(false);
          if (result.ok) setOpen(false);
          else setError(result.message);
        }}>Add</button>
      </div>
    </fieldset>
  );
}

/** The event's dates in order, each with the email that goes out before it and a switch for those emails. */
export function EventDates({ event, userTz, now, reminders, practice, emailsOn, onReminder, onAddReminder, onRemoveReminder }: {
  event: EventRecord;
  userTz: string;
  now: Date;
  reminders: ReminderRow[];
  practice: boolean;
  /** Off for every event, in Settings. */
  emailsOn: boolean;
  onReminder: (kind: ReminderKind, on: boolean) => void;
  onAddReminder: (input: { kind: ReminderKind; at: string }) => Promise<Outcome>;
  onRemoveReminder: (id: string) => void;
}) {
  const next = nextStep(event, now);
  const at = (d: Date) => `${dayText(d, userTz, now)}, ${clockText(d, userTz)}`;
  const pending = reminders.filter((r) => isPending(r, now)).sort((a, b) => a.remindAt.getTime() - b.remindAt.getTime());

  const rows = REMINDER_KINDS.flatMap((kind) => {
    const value = event[FIELD[kind]];
    const due = deadlineOf(kind, event);
    if (!value || !due) return [];
    // A start given as a day is still ahead until that day is over.
    const past = toInstant(value, event.timezone, 'end') < now;
    const registered = kind === 'registration' && (event.status === 'registered' || event.status === 'attended');
    const mine = pending.filter((r) => r.kind === kind && r.deadlineAt.getTime() === due.getTime());
    return [{ kind, due, past, registered, timed: value.length > 10, mine, current: !!next && KIND_OF[next.kind] === kind }];
  }).sort((a, b) => a.due.getTime() - b.due.getTime());

  const opens = event.registrationOpen ? toInstant(event.registrationOpen, event.timezone, 'start') : null;
  const own = pending.filter((r) => isOwn(r.key));
  const ahead = rows.filter((r) => !r.past && !r.registered);
  const sent = reminders.filter((r) => r.state === 'missed').length;

  if (!rows.length) return null;
  return (
    <section>
      <h2 className="sub-title">Dates and emails</h2>
      {ahead.length > 0 && (practice || !emailsOn) && (
        <p className="quiet">{practice ? 'Practice mode: the times are real, but no emails are sent.' : 'Reminder emails are off for every event. You can turn them on in Settings.'}</p>
      )}
      <ul className="steps">
        {opens && opens > now && (
          <li><div><b>Registration opens</b><span>{dayText(opens, userTz, now)}{event.registrationOpen!.length > 10 ? ` at ${clockText(opens, userTz)}` : ''}</span></div></li>
        )}
        {rows.map((r) => {
          const on = !event.disabledReminders.includes(r.kind);
          const switchable = !r.past && !r.registered && matters(r.kind, event);
          const mail = r.registered ? 'Done' : r.past ? 'Passed'
            : !matters(r.kind, event) ? (event.status === 'skipped' ? 'No email' : 'Emails start once you’re registered')
            : !on ? 'No email'
            : !r.mine.length ? 'No more emails'
            : r.mine[0].remindAt <= now ? 'Email on its way'
            : r.mine.length === 1 ? `Email ${at(r.mine[0].remindAt)}` : `${r.mine.length} emails, next ${at(r.mine[0].remindAt)}`;
          const soon = r.current && r.kind !== 'event_start' && r.due.getTime() - now.getTime() <= 3 * 864e5;
          return (
            <li key={r.kind} className={[r.registered ? 'done' : '', r.current ? 'current' : '', soon ? 'hot' : ''].filter(Boolean).join(' ')}>
              <div>
                <b>{r.registered ? 'Registered' : KIND_DATE[r.kind]}</b>
                <span>{r.registered ? 'Registration closes ' : ''}{dayText(r.due, userTz, now)}{r.timed ? ` at ${clockText(r.due, userTz)}` : ''}</span>
              </div>
              <span className={`mail${switchable ? '' : ' end'}`}>{mail}</span>
              {switchable && <Switch on={on} label={`Email me before: ${KIND_DATE[r.kind]}`} onChange={(v) => onReminder(r.kind, v)} />}
            </li>
          );
        })}
      </ul>
      {sent > 0 && <p className="quiet">{sent === 1 ? '1 email didn’t send.' : `${sent} emails didn’t send.`}</p>}
      {own.length > 0 && (
        <ul className="own" aria-label="Reminders you added">
          {own.map((r) => (
            <li key={r.id}>
              <span>{r.key.split(':')[1] === 'snooze' ? 'Remind again' : 'You added'} {at(r.remindAt)}</span>
              <button type="button" className="text-btn" aria-label={`Remove the reminder for ${at(r.remindAt)}`} onClick={() => onRemoveReminder(r.id)}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      {ahead.length > 0 && (
        <AddReminder kinds={REMINDER_KINDS.filter((k) => applies(k, event) && (deadlineOf(k, event)?.getTime() ?? 0) > now.getTime())}
          today={DateTime.fromJSDate(now, { zone: userTz }).toFormat('yyyy-MM-dd')} onAdd={onAddReminder} />
      )}
    </section>
  );
}
