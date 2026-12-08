'use client';

import { Check } from 'lucide-react';
import { DateTime } from 'luxon';
import { useEffect, useState } from 'react';
import { toInstant } from '@/lib/domain/dates';
import { REMINDER_KINDS, type EventRecord, type ReminderKind, type Status } from '@/lib/domain/types';
import type { ReminderRow } from '@/lib/server/store';
import { Dialog } from '@/components/ui/Dialog';
import { DeadlineChip, OfficialPageButton, StatusMenu } from './chips';
import { Cover } from './EventCard';
import { feeLabel, formatLocal, KIND_LABEL, MODE_LABEL, TYPE_LABEL } from './labels';

const MILESTONES = [
  ['registrationOpen', 'Registration opens', 'start'],
  ['registrationClose', 'Registration closes', 'end'],
  ['submissionDeadline', 'Submission deadline', 'end'],
  ['resultDate', 'Results', 'end'],
  ['eventStart', 'Event starts', 'start'],
  ['eventEnd', 'Event ends', 'end'],
] as const;

const KIND_FIELD: Record<ReminderKind, 'registrationClose' | 'submissionDeadline' | 'eventStart'> = {
  registration: 'registrationClose', submission: 'submissionDeadline', event_start: 'eventStart',
};

const STATE_LABEL = { scheduled: 'Scheduled', sending: 'Sending', sent: 'Sent', missed: "Didn't send", cancelled: '' };

export interface Draft { notes: string; tags: string }

export function EventDetail({
  event, userTz, now, onClose, onEdit, onStatus, onDelete, onReminder, onSaveNotes, loadReminders, draft, onDraft, footer,
}: {
  event: EventRecord;
  userTz: string;
  now: Date;
  onClose: () => void;
  onEdit: (id: string) => void;
  onStatus: (id: string, status: Status) => void;
  onDelete: (id: string) => void;
  onReminder: (id: string, kind: ReminderKind, on: boolean) => void;
  onSaveNotes: (draft: Draft) => void;
  loadReminders: (id: string) => Promise<ReminderRow[]>;
  draft?: Draft;
  onDraft: (draft: Draft) => void;
  footer: React.ReactNode;
}) {
  const [reminders, setReminders] = useState<ReminderRow[]>([]);
  const { notes, tags } = draft ?? { notes: event.notes ?? '', tags: event.tags.join(', ') };
  const [expanded, setExpanded] = useState(false);

  // Reload whenever the event changes, since that replans its reminders.
  useEffect(() => {
    let current = true;
    loadReminders(event.id).then((rows) => current && setReminders(rows), () => {});
    return () => { current = false; };
  }, [event, loadReminders]);

  const timeline = MILESTONES.flatMap(([key, label, edge]) => {
    const value = event[key];
    return value ? [{ label, value, at: toInstant(value, event.timezone, edge) }] : [];
  }).sort((a, b) => a.at.getTime() - b.at.getTime());

  const facts: [string, string | null][] = [
    ['Organizer', event.organizer],
    ['Type', event.type && TYPE_LABEL[event.type]],
    ['Mode', event.mode && MODE_LABEL[event.mode]],
    ['Location', [event.location, event.country].filter(Boolean).join(', ') || null],
    ['Fee', feeLabel(event)],
    ['Timezone', timeline.length ? event.timezone : null],
  ];
  const description = event.description;
  const long = !!description && (description.length > 300 || description.split('\n').length > 6);
  const kinds = REMINDER_KINDS.filter((kind) => event[KIND_FIELD[kind]]);
  const formatAt = (d: Date) => DateTime.fromJSDate(d, { zone: userTz }).setLocale('en-US').toFormat('LLL d, h:mm a');

  return (
    <Dialog title={event.title} variant="panel" onClose={onClose} footer={footer}>
      <div className="detail">
        <Cover event={event} />
        <div className="row wrap">
          <DeadlineChip event={event} userTz={userTz} now={now} size="lg" />
          <StatusMenu value={event.status} onChange={(s) => onStatus(event.id, s)} />
        </div>
        <div className="row wrap">
          <OfficialPageButton url={event.sourceUrl} onAddLink={() => onEdit(event.id)} variant="primary" />
          <button type="button" className="btn secondary" onClick={() => onEdit(event.id)}>Edit</button>
          <button type="button" className="btn ghost danger-text" onClick={() => onDelete(event.id)}>Delete</button>
        </div>

        <dl className="facts">
          {facts.filter(([, v]) => v).map(([name, value]) => (
            <div key={name}>
              <dt className="caption muted">{name}</dt>
              <dd className="wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>

        {description && (
          <section>
            <h3 className="title">About</h3>
            <p className={`about${long && !expanded ? ' clamped' : ''}`}>{description}</p>
            {long && (
              <button type="button" className="link" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
                {expanded ? 'Show less' : 'Read more'}
              </button>
            )}
          </section>
        )}

        <section>
          <h3 className="title">Timeline</h3>
          {timeline.length === 0 ? (
            <p className="muted">No dates yet.</p>
          ) : (
            <ol className="timeline" aria-label="Timeline">
              {timeline.map((step) => {
                const done = step.at <= now;
                return (
                  <li key={step.label} className={done ? 'done' : ''}>
                    <strong>{step.label}</strong>
                    <span className="caption muted num">
                      {formatLocal(step.value)}
                      {done && <> <Check size={12} aria-label="passed" /></>}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <section>
          <h3 className="title">Reminders</h3>
          {kinds.length === 0 && <p className="muted">Add a deadline or start date to get reminders.</p>}
          {kinds.map((kind) => {
            const rows = reminders.filter((r) => r.kind === kind && r.state !== 'cancelled');
            return (
              <div key={kind} className="reminder">
                <label className="check">
                  <input type="checkbox" checked={!event.disabledReminders.includes(kind)}
                    onChange={(e) => onReminder(event.id, kind, e.target.checked)} />
                  {KIND_LABEL[kind]} reminders
                </label>
                <ul className="caption muted num">
                  {rows.map((r) => <li key={r.id}>{formatAt(r.remindAt)} · {STATE_LABEL[r.state]}</li>)}
                  {rows.length === 0 && <li>Nothing scheduled for this status and date.</li>}
                </ul>
              </div>
            );
          })}
        </section>

        <section className="form">
          <h3 className="title">Notes and tags</h3>
          <div className="field">
            <label htmlFor="detail-notes">Notes</label>
            <textarea id="detail-notes" className="input" rows={4} value={notes} onChange={(e) => onDraft({ notes: e.target.value, tags })} />
          </div>
          <div className="field">
            <label htmlFor="detail-tags">Tags, separated by commas</label>
            <input id="detail-tags" className="input" value={tags} onChange={(e) => onDraft({ notes, tags: e.target.value })} />
          </div>
          <div className="row wrap">
            <button type="button" className="btn secondary" onClick={() => onSaveNotes({ notes, tags })}>
              Save notes and tags
            </button>
            {draft && <span className="caption muted">Not saved yet</span>}
          </div>
        </section>
      </div>
    </Dialog>
  );
}
