'use client';

import { ArrowUpRight, CalendarDays, Check, ChevronLeft, Ellipsis, Globe, MapPin, Monitor, Ticket, type LucideIcon } from 'lucide-react';
import { DateTime } from 'luxon';
import { useEffect, useState, useId } from 'react';
import { toInstant } from '@/lib/domain/dates';
import { REMINDER_KINDS, type EventRecord, type ReminderKind, type Status } from '@/lib/domain/types';
import { applies } from '@/lib/domain/reminders';
import { urgencyOf } from '@/lib/domain/urgency';
import { calendarEntry, entryIcs, googleUrl, outlookUrl } from '@/lib/server/ics';
import type { ReminderRow } from '@/lib/server/store';
import { Dialog } from '@/components/ui/Dialog';
import { Choices } from '@/components/ui/Choices';
import { DateInput } from '@/components/ui/DateInput';
import { TimeInput } from '@/components/ui/TimeInput';
import type { Outcome } from '@/lib/server/reminders';
import { DeadlineChip, OfficialPageButton } from './chips';
import { dateRange, feeLabel, formatLocal, isGoing, KIND_LABEL, MODE_LABEL, TYPE_LABEL } from './labels';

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

const STATE_LABEL = { scheduled: 'Scheduled', sending: 'Sending', sent: 'Sent', missed: "Didn't send", cancelled: '', off: '' };

const isOwnReminder = (key: string) => key.split(':')[1] === 'custom' || key.split(':')[1] === 'snooze';

function AddReminder({
  kinds, today, onAdd,
}: {
  kinds: ReminderKind[];
  today: string;
  onAdd: (input: { kind: ReminderKind; at: string }) => Promise<Outcome>;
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
  if (!open) {
    return <button type="button" className="btn secondary sm" onClick={() => setOpen(true)}>Add reminder</button>;
  }
  return (
    <fieldset className="add-reminder">
      <legend className="sr-only">Add a reminder</legend>
      {kinds.length > 1 && (
        <Choices label="Before" value={chosen} options={kinds.map((k) => [k, KIND_LABEL[k]])} onChange={(v) => setKind(v as ReminderKind)} />
      )}
      <div className="range">
        <div className="field">
          <label htmlFor="rem-date">Date</label>
          <DateInput id="rem-date" label="Date" value={date} today={today} onChange={setDate} />
        </div>
        <div className="field">
          <label htmlFor="rem-time">Time</label>
          <TimeInput id="rem-time" value={time} onChange={setTime} />
        </div>
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
      <div className="row">
        <button type="button" className="btn primary sm" disabled={!valid || busy} onClick={async () => {
          setBusy(true);
          const result = await onAdd({ kind: chosen, at: `${date}T${time}` });
          setBusy(false);
          if (result.ok) setOpen(false);
          else setError(result.message);
        }}>Add</button>
        <button type="button" className="btn ghost sm" onClick={() => { setOpen(false); setError(''); }}>Cancel</button>
      </div>
    </fieldset>
  );
}

export interface Draft { notes: string; tags: string }

const SECTIONS = [['timeline', 'Timeline'], ['reminders', 'Reminders'], ['notes', 'Notes']] as const;
type Section = (typeof SECTIONS)[number][0];

/** Once the new section has laid out, scroll just enough to show it. */
function reveal(tab: HTMLElement) {
  const sections = tab.closest<HTMLElement>('.sections')!;
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  setTimeout(() => sections.scrollIntoView?.({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' }), 30);
}

export function EventDetail({
  event, userTz, now, wide, onClose, onEdit, onStatus, onDelete, onCopy, onReminder, onAddReminder, onRemoveReminder, onSaveNotes, loadReminders,
  draft, onDraft, footer, onBack,
}: {
  event: EventRecord;
  userTz: string;
  now: Date;
  /** Beside the list on wide screens; a full screen dialog otherwise. */
  wide: boolean;
  onClose: () => void;
  onEdit: (id: string) => void;
  onStatus: (id: string, status: Status) => void;
  onDelete: (id: string) => void;
  onCopy: (url: string) => void;
  onReminder: (id: string, kind: ReminderKind, on: boolean) => void;
  onAddReminder: (input: { kind: ReminderKind; at: string }) => Promise<Outcome>;
  onRemoveReminder: (reminderId: string) => Promise<Outcome>;
  onSaveNotes: (draft: Draft) => void;
  loadReminders: (id: string) => Promise<ReminderRow[]>;
  draft?: Draft;
  onDraft: (draft: Draft) => void;
  footer: React.ReactNode;
  /** Returns to the list this was opened from, where that list is not beside it. */
  onBack?: () => void;
}) {
  const [reminders, setReminders] = useState<ReminderRow[]>([]);
  const { notes, tags } = draft ?? { notes: event.notes ?? '', tags: event.tags.join(', ') };
  const [expanded, setExpanded] = useState(false);
  const [picked, setPicked] = useState<Section | null>(null);
  const ids = useId();
  const section = picked ?? (draft || event.notes || event.tags.length > 0 ? 'notes' : 'timeline');
  const show = (value: Section, tab: HTMLElement) => {
    setPicked(value);
    reveal(tab);
  };
  function moveSection(e: React.KeyboardEvent<HTMLElement>, i: number) {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + SECTIONS.length) % SECTIONS.length;
    const tab = e.currentTarget.parentElement!.children[next] as HTMLElement;
    tab.focus();
    show(SECTIONS[next][0], tab);
  }
  const [broken, setBroken] = useState<string | null>(null);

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

  const place = event.mode === 'online'
    ? [['Online', event.country].filter(Boolean).join(', '), event.location].filter(Boolean).join(' · ')
    : [
        [event.location, event.country && !event.location?.includes(event.country) ? event.country : null].filter(Boolean).join(', '),
        event.mode === 'hybrid' || !event.location ? event.mode && MODE_LABEL[event.mode] : null,
      ].filter(Boolean).join(' · ');
  // When, where and what it costs: one list under the title, an icon in place of each label.
  const facts: [string, LucideIcon, string | null][] = [
    ['When', CalendarDays, dateRange(event)],
    ['Where', event.mode === 'online' ? Monitor : MapPin, place || null],
    ['Fee', Ticket, feeLabel(event)],
    ['Timezone', Globe, timeline.length && event.timezone !== userTz ? `Times are in ${event.timezone}` : null],
  ];
  // A venue can be found on a map; an online event cannot.
  const venue = event.mode === 'online' ? null : event.location;
  const mapUrl = venue && `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    [venue, event.country && !venue.includes(event.country) ? event.country : null].filter(Boolean).join(', '),
  )}`;
  const subtitle = [
    `${event.type ? TYPE_LABEL[event.type] : 'Event'}${event.organizer ? ` by ${event.organizer}` : ''}`,
    event.status === 'interested' ? 'Interested' : null,
  ].filter(Boolean).join(' · ');
  // Once you are in, registration dates are history in all but name.
  const next = timeline.find((step) => step.at > now && !(isGoing(event.status) && step.label.startsWith('Registration')));
  /** How far off the next step is, counted in your own calendar days. */
  const away = (at: Date) => {
    const day = (d: Date) => DateTime.fromJSDate(d, { zone: userTz }).startOf('day');
    const days = Math.round(day(at).diff(day(now), 'days').days);
    return days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`;
  };
  const key = event.registrationClose ?? event.eventStart;
  const started = !!event.eventStart && toInstant(event.eventStart, event.timezone, 'start') <= now;
  const due = event.submissionDeadline;
  const submissionAhead = !!due && toInstant(due, event.timezone, 'end') > now;
  // Once there is nothing left to chase, the box states where you stand instead of the deadline.
  const standing = {
    registered: ['Registered', submissionAhead ? `Submission due ${formatLocal(due)}` : 'No more registration reminders'],
    attended: ['Attended', 'Reminders are off'],
    skipped: ['Skipped', 'No reminders will be sent'],
  }[event.status as 'registered'];
  const tone = isGoing(event.status)
    ? 'done'
    : standing ? 'none' : urgencyOf(event.registrationClose, event.timezone, userTz, now).tone;
  const setStatus = (status: Status) => onStatus(event.id, status);
  const description = event.description;
  const long = !!description && (description.length > 300 || description.split('\n').length > 6);
  const kinds = REMINDER_KINDS.filter((kind) => event[KIND_FIELD[kind]]);
  const today = DateTime.fromJSDate(now, { zone: userTz }).toFormat('yyyy-MM-dd');
  const formatAt = (d: Date) => DateTime.fromJSDate(d, { zone: userTz }).setLocale('en-US').toFormat('LLL d, h:mm a');

  /** Runs a menu item and closes the menu. */
  const pick = (run: () => void) => (e: React.MouseEvent) => {
    const menu = e.currentTarget.closest('details')!;
    menu.querySelector('summary')!.focus(); // so focus has somewhere to return to
    menu.open = false;
    run();
  };

  const entry = calendarEntry(event, now);
  const download = () => {
    const url = URL.createObjectURL(new Blob([entryIcs(entry!, now)], { type: 'text/calendar' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${event.title.replace(/[^w]+/g, '-').replace(/^-|-$/g, '') || 'event'}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const more = (
    <details className="menu">
      <summary aria-label="More actions" data-tip="More actions"><Ellipsis size={20} aria-hidden /></summary>
      <div className="menu-list">
        <button type="button" onClick={pick(() => onEdit(event.id))}>Edit</button>
        {event.sourceUrl && <button type="button" onClick={pick(() => onCopy(event.sourceUrl!))}>Copy link</button>}
        {event.status === 'saved' && !started && (
          <button type="button" onClick={pick(() => setStatus('interested'))}>Mark interested</button>
        )}
        {started && event.status !== 'attended' && (
          <button type="button" onClick={pick(() => setStatus('attended'))}>Mark attended</button>
        )}
        {event.status !== 'skipped' && (
          <button type="button" onClick={pick(() => setStatus('skipped'))}>Skip this event</button>
        )}
        {event.status !== 'saved' && event.status !== 'registered' && (
          <button type="button" onClick={pick(() => setStatus('saved'))}>Back to saved</button>
        )}
        {entry && (
          <div className="menu-group" role="group" aria-label="Add to calendar">
            <span className="menu-label" aria-hidden>Add to calendar</span>
            <a href={googleUrl(entry)} target="_blank" rel="noopener noreferrer">Google Calendar</a>
            <a href={outlookUrl(entry)} target="_blank" rel="noopener noreferrer">Outlook</a>
            <button type="button" onClick={pick(download)}>Download .ics</button>
          </div>
        )}
        <button type="button" className="danger-text" aria-label={`Delete ${event.title}`}
          onClick={pick(() => onDelete(event.id))}>
          Delete
        </button>
      </div>
    </details>
  );

  const body = (
    <div className="detail">
      {/* Back and the menu share one row, so the title below has the full width. */}
      {onBack && (
        <div className="detail-top">
          <button type="button" className="btn secondary back" onClick={onBack}>
            <ChevronLeft size={16} aria-hidden /> Back to list
          </button>
          {more}
        </div>
      )}
      <div className="detail-head">
        <div className="wrap-anywhere">
          {wide && <h2 className="h2">{event.title}</h2>}
          <p className="muted">{subtitle}</p>
        </div>
        {!onBack && more}
      </div>

      <dl className="facts">
        {facts.map(([name, Icon, value]) => value && (
          <div key={name} className="fact">
            <dt><Icon size={16} aria-hidden /><span className="sr-only">{name}</span></dt>
            <dd className="wrap-anywhere">
              {name === 'Where' && mapUrl ? (
                <a className="place-link" href={mapUrl} target="_blank" rel="noopener noreferrer" data-tip="Open in Google Maps">
                  {value}<ArrowUpRight size={14} aria-hidden />
                </a>
              ) : value}
            </dd>
          </div>
        ))}
      </dl>

      {event.imageUrl && broken !== event.imageUrl && (
        // Any host can be pasted, so this is a plain img.
        // eslint-disable-next-line @next/next/no-img-element
        <img className="detail-image" src={event.imageUrl} alt="" referrerPolicy="no-referrer"
          onError={() => setBroken(event.imageUrl)} />
      )}

      {/* Two lines in every status, so changing it moves nothing. */}
      <div className={`callout-date tone-${tone}`}>
        {standing ? (
          <>
            <div className="callout-top">
              <b>{isGoing(event.status) && <Check size={20} aria-hidden />}{standing[0]}</b>
              {event.status === 'registered' && (
                <button type="button" className="link quiet" aria-label="Undo registration" onClick={() => setStatus('saved')}>
                  Undo
                </button>
              )}
            </div>
            <span className="muted">{standing[1]}</span>
          </>
        ) : (
          <>
            <div className="callout-top">
              <span className="muted">
                {event.registrationClose ? 'Registration closes' : event.eventStart ? 'Event starts' : 'Deadline'}
              </span>
              {event.registrationClose && <DeadlineChip event={event} userTz={userTz} now={now} />}
            </div>
            {key ? <b>{formatLocal(key)}</b> : (
              <button type="button" className="link" onClick={() => onEdit(event.id)}>Add a deadline</button>
            )}
          </>
        )}
      </div>

      <div className="detail-actions">
        {!isGoing(event.status) && (
          <button type="button" className="btn primary" onClick={() => setStatus('registered')}>Mark registered</button>
        )}
        {/* One main button: once there is nothing to register, it is the official page. */}
        <OfficialPageButton url={event.sourceUrl} onAddLink={() => onEdit(event.id)} main={isGoing(event.status)} />
      </div>

      {description && (
        <section>
          <p className={`about${long && !expanded ? ' clamped' : ''}`}>{description}</p>
          {long && (
            <button type="button" className="link" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
              {expanded ? 'Show less' : 'Read more'}
            </button>
          )}
        </section>
      )}

      {/* One section at a time, in the same control as the list's tabs. */}
      <div className="sections">
        <div className="segmented" role="tablist" aria-label="More about this event">
          {SECTIONS.map(([value, label], i) => (
            <button key={value} id={`${ids}-${value}`} type="button" role="tab" aria-selected={section === value}
              aria-controls={`${ids}-panel`} tabIndex={section === value ? 0 : -1}
              onClick={(e) => show(value, e.currentTarget)} onKeyDown={(e) => moveSection(e, i)}>
              {label}
            </button>
          ))}
        </div>

        <div id={`${ids}-panel`} className="section-panel" role="tabpanel" aria-labelledby={`${ids}-${section}`}>
          {section === 'timeline' && (
            <>
              {timeline.length === 0 ? (
                <p className="muted">No dates yet.</p>
              ) : (
                <ol className="timeline" aria-label="Timeline">
                  {timeline.map((step) => {
                    const done = step.at <= now;
                    return (
                      <li key={step.label} className={done ? 'done' : step === next ? 'next' : ''}
                        aria-current={step === next ? 'step' : undefined}>
                        <strong>{step.label}</strong>
                        <span className="caption muted num">
                          {formatLocal(step.value)}
                          {step === next && <> · <span className="away">{away(step.at)}</span></>}
                          {done && <span className="sr-only">, passed</span>}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              )}
            </>
          )}

          {section === 'reminders' && (
            <>
              {kinds.length === 0 && <p className="muted">Add a deadline or start date to get reminders.</p>}
              {kinds.map((kind) => {
                const rows = reminders.filter((r) => r.kind === kind && r.state !== 'cancelled' && r.state !== 'off');
                return (
                  <div key={kind} className="reminder">
                    <label className="check">
                      <input type="checkbox" checked={!event.disabledReminders.includes(kind)}
                        onChange={(e) => onReminder(event.id, kind, e.target.checked)} />
                      {KIND_LABEL[kind]} reminders
                    </label>
                    <ul className="caption muted num">
                      {rows.map((r) => (
                        <li key={r.id}>
                          {formatAt(r.remindAt)} · {STATE_LABEL[r.state]}
                          {isOwnReminder(r.key) && r.state === 'scheduled' && (
                            <> · Added by you · <button type="button" className="link quiet" aria-label="Remove reminder"
                              onClick={() => void onRemoveReminder(r.id)}>Remove</button></>
                          )}
                        </li>
                      ))}
                      {rows.length === 0 && <li>Nothing scheduled.</li>}
                    </ul>
                  </div>
                );
              })}
              {kinds.length > 0 && <AddReminder kinds={kinds.filter((k) => applies(k, event))} today={today} onAdd={onAddReminder} />}
            </>
          )}

          {section === 'notes' && (
            <div className="form">
              <textarea id="detail-notes" className="input" rows={4} value={notes} aria-label="Your notes"
                placeholder="Write a note" onChange={(e) => { setPicked('notes'); onDraft({ notes: e.target.value, tags }); }} />
              <div className="field">
                <label htmlFor="detail-tags">Tags</label>
                <input id="detail-tags" className="input" value={tags} placeholder="Separate with commas"
                  onChange={(e) => { setPicked('notes'); onDraft({ notes, tags: e.target.value }); }} />
              </div>
              {draft && (
                <div className="row">
                  <button type="button" className="btn secondary" onClick={() => onSaveNotes({ notes, tags })}>Save notes</button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return wide ? (
    <aside className="side-detail" aria-label="Event details">{body}</aside>
  ) : (
    <Dialog title={event.title} variant="panel" onClose={onClose} footer={footer}>{body}</Dialog>
  );
}
