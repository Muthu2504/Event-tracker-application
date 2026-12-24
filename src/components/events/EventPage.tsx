'use client';

import { ArrowUpRight, CalendarPlus, Check, ChevronLeft, Download, Ellipsis, Link2, Pencil, Trash2, UserCheck, UserX } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { eventEndInstant, tabOf, toInstant } from '@/lib/domain/dates';
import { canPlan } from '@/lib/domain/plan';
import { clockText, daysUntil, dayText, nextStep, stepText, toneOf } from '@/lib/domain/journey';
import type { EventRecord, Status } from '@/lib/domain/types';
import { calendarEntry, entryIcs, googleUrl, outlookUrl } from '@/lib/server/ics';
import type { ReminderRow } from '@/lib/server/store';
import { useEvents } from '@/components/useEvents';
import { Menu, MenuDivider, MenuItem, MenuLabel, MenuLink } from '@/components/ui/Menu';
import { Toast } from '@/components/ui/Toast';
import type { EventActions } from './actions-type';
import { Art } from './Art';
import { EventDates } from './EventDates';
import { EventGone } from './EventGone';
import { EventSheet, type SheetState } from './EventSheet';
import { noteDeleted } from './deleted';
import { Notices } from './Notices';
import { Plan } from './Plan';
import { feeLabel, OPEN_LABEL, whenText, whereText } from './labels';

/** The description, cut to a few lines when it is long, with a way to read it all. */
function About({ text }: { text: string }) {
  const [all, setAll] = useState(false);
  const long = text.length > 220;
  return (
    <section>
      <h2 className="sub-title">About</h2>
      <p className={`about${long && !all ? ' cut' : ''}`}>{text}</p>
      {long && <button type="button" className="text-btn" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : 'Show more'}</button>}
    </section>
  );
}

const SAID: Record<Status, (title: string) => string> = {
  registered: (t) => `You’re going to ${t}.`,
  attended: () => 'Marked as attended.',
  skipped: () => 'Marked as not going. Its emails are off.',
  saved: () => 'Marked as not registered.',
  interested: () => 'Marked as not registered.',
};

export function EventPage({
  events: serverEvents, eventId, userTz, now: serverNow, actions, practice, emailsOn = true, navigate = (url) => window.location.assign(url),
}: {
  events: EventRecord[];
  eventId: string;
  userTz: string;
  now: string;
  actions: EventActions;
  practice: boolean;
  emailsOn?: boolean;
  navigate?: (url: string) => void;
}) {
  const state = useEvents({ events: serverEvents, actions, now: serverNow });
  const { events, now } = state;
  const event = events.find((e) => e.id === eventId);
  const [form, setForm] = useState<SheetState>(null);
  const [reminders, setReminders] = useState<ReminderRow[]>([]);
  const [changed, setChanged] = useState<{ to: Status; was: Status } | null>(null);
  const [removed, setRemoved] = useState<string | null>(null);
  const [notes, setNotes] = useState(event?.notes ?? '');
  // What the Edit form saves must show here, not be written back over by the old text.
  const savedNotes = event?.notes ?? '';
  useEffect(() => { setNotes(savedNotes); }, [savedNotes]);

  // Reload whenever the event changes, since that replans its reminders.
  useEffect(() => {
    let current = true;
    actions.listReminders(eventId).then((rows) => current && setReminders(rows), () => {});
    return () => { current = false; };
  }, [event, eventId, actions]);

  const panel = useRef<HTMLDivElement>(null);
  const registerButton = useRef<HTMLButtonElement>(null);

  if (!event) return <EventGone />;

  const step = nextStep(event, now);
  const tone = toneOf(event, step, now, userTz);
  const over = tabOf(event, now) === 'past';
  const started = !!event.eventStart && toInstant(event.eventStart, event.timezone, 'start') <= now;
  const going = event.status === 'registered';
  const url = event.sourceUrl ?? event.canonicalUrl;
  const entry = calendarEntry(event, now);

  // The one thing to know now, and what stands behind it.
  const [head, sub] = ((): [string, string] => {
    const end = eventEndInstant(event);
    const day = (d: Date) => dayText(d, userTz, now, true);
    if (event.status === 'attended') return ['You went to this one', end ? day(end) : ''];
    if (over) return [`This ended on ${day(end!)}`, ''];
    if (event.status === 'skipped') return ['You’re not going', 'Reminder emails are off for this event.'];
    if (step) {
      const days = daysUntil(step.at, now, userTz);
      const time = step.dateOnly ? '' : ` at ${clockText(step.at, userTz)}`;
      if (step.kind === 'on' && step.dateOnly && days <= 0) {
        const start = toInstant(event.eventStart!, event.timezone, 'start');
        if (daysUntil(start, now, userTz) < 0) return ['On now', 'Last day'];
        return ['On today', event.eventStart!.length === 16 ? `Started at ${clockText(start, userTz)}` : ''];
      }
      if (step.kind === 'on') return ['On now', `Until ${dayText(step.at, userTz, now)}${time}`];
      const closed = step.kind === 'starts' && !going && event.registrationClose ? ' Registration has closed.' : '';
      return [stepText({ ...step, dateOnly: true }, now, userTz, { long: true, relative: false }),
        `${days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`}${time}${closed && `.${closed}`}`];
    }
    if (event.registrationClose && !going) return ['Registration has closed', `It closed on ${day(toInstant(event.registrationClose, event.timezone, 'end'))}.`];
    if (event.submissionDeadline) return ['The submission date has passed', day(toInstant(event.submissionDeadline, event.timezone, 'end'))];
    return ['No date yet', going ? 'Add when it starts and we’ll email you before it.' : 'Add one and we’ll email you before it.'];
  })();
  const undated = !step && !over && head === 'No date yet';

  const choose = async (to: Status) => {
    const was = event.status;
    if (!(await state.setStatus(event.id, to))) return;
    setChanged({ to, was });
    // The button just pressed is gone, so the focus goes to what replaced it.
    requestAnimationFrame(() => (to === 'registered' ? panel.current : registerButton.current)?.focus({ preventScroll: true }));
  };
  const download = () => {
    const link = URL.createObjectURL(new Blob([entryIcs(entry!, now)], { type: 'text/calendar' }));
    const a = document.createElement('a');
    a.href = link;
    a.download = `${event.title.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '') || 'event'}.ics`;
    a.click();
    URL.revokeObjectURL(link);
  };
  const remove = async () => {
    const result = await actions.deleteEvent(event.id).catch(() => null);
    if (result?.ok) noteDeleted(event.id, event.title);
    if (result?.ok) navigate(`/?deleted=${event.id}`);
    else state.setToast({ message: result?.message ?? 'Something went wrong. Try again.' });
  };
  const saveNotes = () => void state.change(
    async () => {
      const fresh = (await actions.listEvents()).find((e) => e.id === event.id);
      if (!fresh) return { ok: false, message: 'This event was deleted.' };
      const { status: _, ...rest } = fresh;
      return actions.updateEvent(event.id, { ...rest, notes });
    },
    () => ({ message: 'Notes saved.' }),
  );
  /** Runs a reminder change, then shows what is really planned. */
  const reminder = async (id: string, on: boolean) => {
    const outcome = await actions.setReminderOn(id, on).catch(() => ({ ok: false, message: 'Something went wrong. Try again.' }));
    await state.refresh();
    if (!outcome.ok) state.setToast({ message: outcome.message });
    return outcome.ok;
  };

  const facts = [
    ['When', ...whenText(event, userTz, now)],
    ['Where', whereText(event), null],
    ['Cost', feeLabel(event), null],
    ['Results', event.resultDate ? dayText(toInstant(event.resultDate, event.timezone, 'end'), userTz, now) : null, null],
    ['Tags', event.tags.join(', ') || null, null],
  ].filter((f): f is [string, string, string | null] => !!f[1]);

  return (
    <article className="ev" data-tone={tone}>
      <div className="side" data-tone={tone}>
        <h1 className={event.title.length > 70 ? 'long' : undefined}>{event.title}</h1>
        {event.organizer && <p>By {event.organizer}</p>}
        <Art title={event.title} tone={tone} imageUrl={event.imageUrl} />
      </div>

      <div className="info">
        <div className="ev-bar">
          <button type="button" className="back" onClick={() => (window.history.length > 1 ? window.history.back() : navigate('/events'))}>
            <ChevronLeft size={20} aria-hidden /> Back
          </button>
          <Menu label="More options" className="icon-btn" tip="More options" trigger={<Ellipsis size={22} aria-hidden />}>
            <MenuItem onSelect={() => setForm({ event })}><Pencil size={20} aria-hidden /> Edit</MenuItem>
            {url && (
              <MenuItem onSelect={() => {
                navigator.clipboard?.writeText(url).then(
                  () => state.setToast({ message: 'Link copied.' }),
                  () => state.setToast({ message: 'Couldn’t copy the link.' }),
                );
              }}><Link2 size={20} aria-hidden /> Copy link</MenuItem>
            )}
            {!over && event.status !== 'skipped' && event.status !== 'attended' && (
              <MenuItem onSelect={() => void choose('skipped')}><UserX size={20} aria-hidden /> Not going</MenuItem>
            )}
            {started && event.status !== 'attended' && (
              <MenuItem onSelect={() => void choose('attended')}><UserCheck size={20} aria-hidden /> Mark attended</MenuItem>
            )}
            {entry && (
              <>
                <MenuDivider />
                <MenuLabel>Add to calendar</MenuLabel>
                <MenuLink href={googleUrl(entry)} external><CalendarPlus size={20} aria-hidden /> Google Calendar</MenuLink>
                <MenuLink href={outlookUrl(entry)} external><CalendarPlus size={20} aria-hidden /> Outlook</MenuLink>
                <MenuItem onSelect={download}><Download size={20} aria-hidden /> Download a file (.ics)</MenuItem>
              </>
            )}
            <MenuDivider />
            <MenuItem danger label={`Delete ${event.title}`} onSelect={() => void remove()}><Trash2 size={20} aria-hidden /> Delete</MenuItem>
          </Menu>
        </div>

        <h2 className="head">{head}</h2>
        {sub && <p className="head-sub">{sub}</p>}
        <div className="acts">
          {undated && <button type="button" className="btn main" onClick={() => setForm({ event })}>Add a date</button>}
          {url && (
            <a className={`btn ${undated || over ? 'alt' : 'main'}`} href={url} target="_blank" rel="noopener noreferrer">
              {step && !over ? OPEN_LABEL[step.kind] : 'Open event page'}<ArrowUpRight size={18} aria-hidden />
            </a>
          )}
          {!over && (event.status === 'saved' || event.status === 'interested') && (
            <button ref={registerButton} type="button" className="btn alt" onClick={() => void choose('registered')}>I’ve registered</button>
          )}
          {event.status === 'skipped' && !over && (
            <button type="button" className="btn alt" onClick={() => void choose('saved')}>I might go after all</button>
          )}
        </div>
        {going && !over && (
          <div className="reg" ref={panel} tabIndex={-1}>
            <span className="reg-tick"><Check size={22} strokeWidth={2.6} aria-hidden /></span>
            <div><b>You’re registered</b><span>{step && step.kind !== 'on' ? 'We’ll only email you about what comes next.' : 'Nothing left to do.'}</span></div>
            <button type="button" className="text-btn" onClick={() => void choose('saved')}>I’m not registered</button>
          </div>
        )}

        <EventDates event={event} userTz={userTz} now={now} reminders={reminders} practice={practice} emailsOn={emailsOn}
          onReminder={(kind, on) => {
            state.optimistic(event.id, {
              disabledReminders: on ? event.disabledReminders.filter((k) => k !== kind) : [...event.disabledReminders, kind],
            });
            void state.change(() => actions.setReminderEnabled(event.id, kind, on));
          }}
          onAddReminder={async (input) => {
            const outcome = await actions.addReminder(event.id, input);
            await state.refresh();
            if (outcome.ok) state.setToast({ message: outcome.message });
            return outcome;
          }}
          onRemoveReminder={async (id) => { if (await reminder(id, false)) setRemoved(id); }} />

        {canPlan(event, now) && <Plan event={event} userTz={userTz} now={now} onSave={(steps) => state.savePlan(event.id, steps)} />}

        {facts.length > 0 && (
          <section>
            <h2 className="sub-title">Details</h2>
            <dl className="facts">
              {facts.map(([name, value, extra]) => <div key={name}><dt>{name}</dt><dd>{value}{extra && <small>{extra}</small>}</dd></div>)}
            </dl>
          </section>
        )}
        {event.description && <About text={event.description} />}
        <section>
          <h2 className="sub-title"><label htmlFor="notes">Notes</label></h2>
          <textarea id="notes" className="input" value={notes} placeholder="Team, ideas, what to bring" onChange={(e) => setNotes(e.target.value)} />
          {notes !== savedNotes && <button type="button" className="btn main save-notes" onClick={saveNotes}>Save notes</button>}
        </section>
      </div>

      {form && (
        <EventSheet form={form} userTz={userTz} actions={actions} refresh={state.refresh} onClose={() => setForm(null)}
          onOpenDuplicate={(id) => navigate(`/events/${id}`)}
          onSaved={async (result) => {
            setForm(null);
            state.setToast({ message: result.message });
            const fresh = await actions.listEvents().catch(() => null);
            if (fresh) state.setEvents(fresh);
          }} />
      )}
      <Notices state={state} events={events} onEdit={(e) => setForm({ event: e })}>
        {changed && (
          <Toast key={changed.to} message={SAID[changed.to](event.title)} seconds={8} onClose={() => setChanged(null)}
            action={{ label: 'Undo', run: () => { const c = changed; setChanged(null); void state.setStatus(event.id, c.was); } }} />
        )}
        {removed && (
          <Toast key={removed} message="Reminder removed." seconds={8} onClose={() => setRemoved(null)}
            action={{ label: 'Undo', run: () => { const id = removed; setRemoved(null); void reminder(id, true); } }} />
        )}
      </Notices>
    </article>
  );
}
