'use client';

import { ArrowUpRight, Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { DateTime } from 'luxon';
import Link from 'next/link';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { band, clockText, daysUntil, dayText, isHot, leftText, remainingText, stepText, stopsOf, toneOf, type Stop } from '@/lib/domain/journey';
import { stepForToday } from '@/lib/domain/plan';
import type { EventRecord, Status } from '@/lib/domain/types';
import type { EventActions } from '@/components/events/actions-type';
import { Art } from '@/components/events/Art';
import { deletedTitle } from '@/components/events/deleted';
import { DraftOffer } from '@/components/events/DraftOffer';
import { EventSheet, useSheet } from '@/components/events/EventSheet';
import { afterSave, Notices, Warning } from '@/components/events/Notices';
import { KIND_OF, OPEN_LABEL } from '@/components/events/labels';
import { Toast } from '@/components/ui/Toast';
import { useEvents } from '@/components/useEvents';
import { columnOf, fits, fitTitle, NARROW, Scene, SHORT, VISIBLE, wheelStepper, type SceneItem } from './scene';
import { Timeline } from './Timeline';

const DAY = 24 * 60 * 60 * 1000;
const useClientLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function Home({
  events: serverEvents, userTz, now: serverNow, actions, warning, emails = {}, emailsOn = true, practice, deleted, search = '',
}: {
  events: EventRecord[];
  userTz: string;
  now: string;
  actions: EventActions;
  warning: { message: string; reminderIds: string[] } | null;
  /** When the next email about a date goes out, by `eventId:kind`. */
  emails?: Record<string, string>;
  emailsOn?: boolean;
  practice: boolean;
  /** An event just deleted from its own page, whose Undo is offered here. */
  deleted?: string;
  search?: string;
}) {
  const state = useEvents({ events: serverEvents, actions, now: serverNow });
  const { events, now, setUndo } = state;
  const [form, setForm] = useSheet(search);
  const [joined, setJoined] = useState<{ id: string; title: string; was: Status } | null>(null);

  useEffect(() => {
    if (!deleted) return;
    setUndo({ id: deleted, title: deletedTitle(deleted) });
    window.history.replaceState(null, '', '/');
  }, [deleted, setUndo]);

  // The nearest thing left to do leads. What is on already gets a line of its own, unless there is nothing else.
  const { stops, on } = useMemo(() => {
    const all = stopsOf(events, now);
    const todo = all.filter((s) => s.step.kind !== 'on');
    return todo.length ? { stops: todo, on: all.filter((s) => s.step.kind === 'on').map((s) => s.event) } : { stops: all, on: [] };
  }, [events, now]);
  const task = useMemo(() => stepForToday(events, now, userTz), [events, now, userTz]);
  const [picked, setPicked] = useState(0);
  const cur = Math.max(0, Math.min(picked, stops.length - 1));
  const stop: Stop | undefined = stops[cur];
  const jump = useRef<-1 | 1 | undefined>(undefined);
  const [said, setSaid] = useState('');

  const go = (to: number, quiet = false) => {
    const next = Math.max(0, Math.min(stops.length - 1, to));
    if (next === cur || !stops[next]) return;
    // Two at a time reads as a move; further than that the cards would only blur past.
    jump.current = Math.abs(next - cur) > 2 ? (next > cur ? 1 : -1) : undefined;
    setPicked(next);
    const s = stops[next];
    if (!quiet) setSaid(`${next + 1} of ${stops.length}: ${s.event.title}, ${stepText(s.step, now, userTz)}`);
  };
  const latest = useRef(go);
  latest.current = go;
  const at = useRef(cur);
  at.current = cur;

  // Each event as it looks from the chosen date: its next date from there on, or gone by.
  const items = useMemo<SceneItem[]>(() => {
    const days = (d: Date) => (d.getTime() - now.getTime()) / DAY;
    return [...new Set(stops.map((s) => s.event))].map((event) => {
      const next = stops.slice(cur).find((s) => s.event === event);
      const shown = next ?? stops.filter((s) => s.event === event).at(-1)!;
      return { id: event.id, title: event.title, tone: toneOf(event, shown.step, now, userTz), until: days(shown.step.until), over: !next };
    });
  }, [stops, cur, now, userTz]);
  const words = new Map(items.map((i) => [i.id, stops.slice(cur).find((s) => s.event.id === i.id)?.step]));
  const ahead = items.filter((i) => !i.over).length;

  const root = useRef<HTMLDivElement>(null);
  const lead = useRef<HTMLElement>(null);
  const scene = useRef<Scene | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useClientLayoutEffect(() => {
    const read = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    read();
    window.addEventListener('resize', read);
    let gone = false;
    void document.fonts?.ready.then(() => { if (!gone) read(); }); // titles are fitted with the real letters
    return () => { gone = true; window.removeEventListener('resize', read); };
  }, []);

  // The title takes the largest size that fits its column.
  const title = stop?.event.title ?? (events.length ? 'You’re all caught up' : 'Add your first event');
  const due = stop ? stepText(stop.step, now, userTz, { long: true }) : '';
  const rest = stop ? remainingText(stop.step, now, userTz) : '';
  const tone = stop && toneOf(stop.event, stop.step, now, userTz);
  useClientLayoutEffect(() => {
    const el = lead.current;
    if (!size || !el) return;
    const phone = size.w <= NARROW;
    const col = columnOf(size.w);
    const plain = size.h < SHORT;
    el.style.width = phone || plain ? '' : `${col}px`;
    const h1 = el.querySelector('h1')!;
    const family = getComputedStyle(h1).fontFamily;
    const big = phone ? 32 : Math.max(38, Math.min(66, size.w * 0.043));
    let px = fitTitle(title, family, col - 4, big, 24, phone ? 2 : 3);
    if (phone && px === 24) px = 22;
    h1.style.fontSize = `${plain ? Math.min(px, 34) : px}px`;
    const line = el.querySelector<HTMLElement>('.due');
    if (line) line.toggleAttribute('data-short', !fits(due, col - (rest ? 4 : 24), phone ? 18 : 21, getComputedStyle(line).fontFamily));
    scene.current?.resize();
  }, [size, title, due, rest]);

  const id = stop?.event.id;
  const seen = useRef(id);
  useEffect(() => {
    if (seen.current === id) return;
    seen.current = id;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    lead.current?.querySelector('h1')?.animate?.([{ opacity: 0.25 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
  }, [id]);

  useEffect(() => {
    const el = root.current!;
    const it = new Scene(el, !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    scene.current = it;
    it.resize();

    const step = wheelStepper((by) => latest.current(at.current + by));
    const wheel = (e: WheelEvent) => { if (window.innerHeight >= SHORT) step(e); };
    el.addEventListener('wheel', wheel, { passive: false });

    let from: [number, number] | null = null;
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && window.innerHeight >= SHORT && !(e.target as Element).closest('.time')) from = [e.clientX, e.clientY];
    };
    const up = (e: PointerEvent) => {
      if (!from) return;
      const [x, y] = [e.clientX - from[0], e.clientY - from[1]];
      from = null;
      const d = Math.abs(x) > Math.abs(y) ? x : y;
      if (Math.abs(d) > 36) latest.current(at.current - Math.sign(d));
    };
    const cancel = () => { from = null; };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);

    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || (e.target as Element).closest?.('input, select, textarea')) return;
      if (document.querySelector('[aria-modal="true"], [role="menu"]')) return;
      const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!by) return;
      e.preventDefault();
      latest.current(at.current + by);
    };
    window.addEventListener('keydown', key);
    return () => {
      it.stop();
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', key);
    };
  }, []);

  const until = stop ? (stop.step.until.getTime() - now.getTime()) / DAY : 0;
  useEffect(() => {
    const today = DateTime.fromJSDate(now, { zone: userTz });
    const day = (d: Date) => dayText(d, userTz, now).replace(/^\S+ /, '');
    scene.current?.show({
      items,
      at: cur ? Math.max(0, until - 0.02) : 0,
      jump: jump.current,
      monday: today.startOf('week').plus({ weeks: 1 }).diff(today, 'days').days,
      label: (days) => day(new Date(now.getTime() + days * DAY + 60_000)),
      here: cur && stop ? dayText(stop.step.at, userTz, now) : 'Today',
    });
    jump.current = undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `items` changes with everything read here
  }, [items]);

  /** The button just pressed now belongs to another event, or is gone, so the keyboard goes to the title. */
  const toTitle = () => requestAnimationFrame(() => {
    const h1 = lead.current?.querySelector('h1');
    (h1?.querySelector('a') ?? h1)?.focus({ preventScroll: true });
  });
  // The next event takes this one's place, so a double click must not register that one too.
  const pressed = useRef(0);
  async function register(event: EventRecord) {
    if (Date.now() - pressed.current < 700) return;
    pressed.current = Date.now();
    if (await state.setStatus(event.id, 'registered')) setJoined({ id: event.id, title: event.title, was: event.status });
    toTitle();
  }

  const url = stop && (stop.event.canonicalUrl ?? stop.event.sourceUrl);
  const going = stop?.event.status === 'registered';
  const mail = (() => {
    if (!stop || going) return '';
    if (practice) return 'Practice mode: no emails are sent';
    if (!emailsOn) return 'Reminder emails are off';
    if (stop.event.disabledReminders.includes(KIND_OF[stop.step.kind])) return 'No email for this date';
    const next = emails[`${stop.event.id}:${KIND_OF[stop.step.kind]}`];
    if (!next) return 'No more emails for this date';
    const when = new Date(next);
    return when <= now ? 'An email is on its way' : `Next email ${dayText(when, userTz, now)}, ${clockText(when, userTz)}`;
  })();
  const undated = events.filter((e) => e.status !== 'skipped' && e.status !== 'attended' && !e.registrationClose && !e.submissionDeadline && !e.eventStart && !e.eventEnd).length;

  return (
    <>
    <div className="stage" ref={root}>
      {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="week" aria-hidden="true"><span /></div>)}

      {/* A picture of the same events; everything in it can also be reached with the buttons and on Events. */}
      <div className="cards" aria-hidden="true">
        {items.map((item) => {
          const event = events.find((e) => e.id === item.id)!;
          const step = words.get(item.id);
          return (
            <div key={item.id}>
              <Link href={`/events/${item.id}`} tabIndex={-1} draggable={false} data-card={item.id} data-tone={item.tone}
                className={`card${event.status === 'registered' ? ' go' : ''}`}>
                <span className="pin" />
                <span className="in">
                  <span className="card-title">{item.title}</span>
                  <span className="sub">{[event.organizer, event.location ?? (event.mode === 'online' ? 'Online' : null)].filter(Boolean).join(', ')}</span>
                  <Art title={item.title} tone={item.tone} imageUrl={event.imageUrl} drawn={false} />
                </span>
                <span className="fog" />
              </Link>
              <div className="tag" data-tag={item.id}><span>{item.title}</span><i>{step ? leftText(step, now, userTz) : ''}</i></div>
            </div>
          );
        })}
      </div>

      <section className="lead" ref={lead} aria-label="Next up">
        {stop ? (
          <>
            <h1><Link href={`/events/${stop.event.id}`}>{title}</Link></h1>
            {/* The time left stands on its colour. Today and tomorrow are already in the sentence, so then the sentence does. */}
            <p className={`due${rest ? isHot(stop.step, now, userTz) ? ' hot' : '' : ' on-tone'}`} data-tone={rest ? undefined : tone}>
              <span className="full">{due}</span><span className="brief">{stepText(stop.step, now, userTz)}</span>
            </p>
            {rest && <p className="rest on-tone" data-tone={tone}><span>{rest}</span></p>}
            <p className={`st${going ? ' ok' : ''}`}>{going ? <><Check size={20} aria-hidden /> You’re registered</> : mail}</p>
            <div className="acts">
              {url
                ? <a className="btn main" href={url} target="_blank" rel="noopener noreferrer">{OPEN_LABEL[stop.step.kind]}<ArrowUpRight size={18} aria-hidden /></a>
                : <Link className="btn main" href={`/events/${stop.event.id}`}>See details</Link>}
              {!going && stop.step.kind !== 'due'
                ? <button type="button" className="btn alt" onClick={() => void register(stop.event)}>I’ve registered</button>
                : url && <Link className="btn alt" href={`/events/${stop.event.id}`}>Details</Link>}
            </div>
          </>
        ) : (
          <>
            <h1 tabIndex={-1}>{title}</h1>
            <p className="rest">{!events.length ? 'Paste a link or a message and Pinned keeps track of the dates.'
              : undated ? `${undated === 1 ? '1 event has' : `${undated} events have`} no date yet.` : 'Nothing needs you right now.'}</p>
            <div className="acts">
              <button type="button" className="btn main" onClick={() => setForm({})}>Add event</button>
              {events.length > 0 && <Link className="btn alt" href="/events">See all events</Link>}
            </div>
          </>
        )}
        {(task || on.length > 0) && (
          <div className="also">
            {task && (
              <p>
                <Link href={`/events/${task.event.id}`}><b>{task.late ? 'Still to do' : 'Today'}: {task.step.text}</b><small>{task.event.title}</small></Link>
                <button type="button" className="text-btn" aria-label={`Done: ${task.step.text}`} onClick={() => {
                  void state.savePlan(task.event.id, task.event.plan!.map((s, i) => (i === task.index ? { ...s, done: true } : s))).then(toTitle);
                }}>Done</button>
              </p>
            )}
            {on.length > 0 && (
              <p>
                <Link href={on.length === 1 ? `/events/${on[0].id}` : '/events'}><b>On now</b><small>{on[0].title}{on.length > 1 && `, and ${on.length - 1} more`}</small></Link>
              </p>
            )}
          </div>
        )}
      </section>

      {ahead > VISIBLE && (
        <Link className="more" href="/events">{ahead - VISIBLE} more<span> after these</span></Link>
      )}

      {stops.length > 0 && (
        <Timeline cur={cur} width={size?.w ?? 0} go={go} here={cur && stop ? dayText(stop.step.at, userTz, now) : 'Today'}
          text={stop ? `${stop.event.title}, ${stepText(stop.step, now, userTz)}` : ''} now={now} userTz={userTz}
          marks={stops.map((s) => {
            const days = Math.max(0, daysUntil(s.step.at, now, userTz));
            return { days, tone: s.event.status === 'registered' && s.step.kind !== 'due' ? 'set' as const : band(days) };
          })}>
          <div className="steps2">
            <button type="button" className="step-btn" aria-label="Previous event" disabled={!cur} onClick={() => go(cur - 1)}><ChevronLeft size={20} aria-hidden /></button>
            <button type="button" className="step-btn" aria-label="Next event" disabled={cur >= stops.length - 1} onClick={() => go(cur + 1)}><ChevronRight size={20} aria-hidden /></button>
            <span className="place">{cur + 1} of {stops.length}</span>
            {cur > 0 && <button type="button" className="text-btn" onClick={() => go(0)}>Back to today</button>}
          </div>
        </Timeline>
      )}
      <p className="sr-only" aria-live="polite">{said}</p>

      <Warning warning={warning} actions={actions} />
    </div>

      {/* Outside the scene, so they open over the top bar and the tabs. */}
      {form && (
        <EventSheet form={form} userTz={userTz} actions={actions} refresh={state.refresh} onClose={() => setForm(null)}
          onOpenDuplicate={(id) => window.location.assign(`/events/${id}`)} onSaved={afterSave(state, actions, setForm)} />
      )}
      <Notices state={state} events={events} onEdit={(event) => setForm({ event })}>
        <DraftOffer formOpen={!!form} onContinue={() => setForm({})} />
        {joined && (
          <Toast key={`joined-${joined.id}`} message={`You’re going to ${joined.title}.`} seconds={8} onClose={() => setJoined(null)}
            action={{ label: 'Undo', run: () => { const j = joined; setJoined(null); void state.setStatus(j.id, j.was).then(toTitle); } }} />
        )}
      </Notices>
    </>
  );
}
