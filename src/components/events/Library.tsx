'use client';

import { CalendarPlus, Plus, SlidersHorizontal, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DateTime } from 'luxon';
import { GROUPS, groupOf, keyDate, marksIn } from '@/lib/domain/calendar';
import { queryEvents, type Query } from '@/lib/domain/query';
import { MODES, STATUSES, type EventRecord, type ReminderKind, type Status } from '@/lib/domain/types';
import type { Result } from '@/lib/server/events';
import { Dialog } from '@/components/ui/Dialog';
import { Toast } from '@/components/ui/Toast';
import type { EventActions } from './actions-type';
import { CalendarView } from './CalendarView';
import { EventRow } from './EventRow';
import { EventDetail, type Draft } from './EventDetail';
import { EventForm } from './EventForm';
import { useMemory } from './LibraryMemory';
import { TypeMenu } from './TypeMenu';
import { MODE_LABEL, STATUS_LABEL } from './labels';

const TABS = [['upcoming', 'Upcoming'], ['ongoing', 'Ongoing'], ['past', 'Past'], ['all', 'All']] as const;
const FILTER_KEYS = ['type', 'mode', 'cost', 'status', 'country', 'tag', 'from', 'to'] as const;
const DEFAULT_QUERY: Query = { tab: 'upcoming', search: '', sort: 'deadline' };

function readQuery(search: string): Query {
  const params = new URLSearchParams(search);
  const query: Record<string, string> = { ...DEFAULT_QUERY };
  for (const key of ['tab', 'search', 'sort', ...FILTER_KEYS]) {
    const value = params.get(key);
    if (value) query[key] = value;
  }
  return query as unknown as Query;
}

type Notice = { message: string } | null;
type FormState = { event?: EventRecord; link?: string } | null;

/** Room for details beside the list. */
function useWide() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const media = window.matchMedia?.('(min-width: 901px)');
    if (!media) return;
    const update = () => setWide(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return wide;
}

export function Library({
  events: serverEvents, userTz, now: serverNow, actions, warning, initialSearch = '', view = 'list',
}: {
  events: EventRecord[];
  userTz: string;
  now: string;
  actions: EventActions;
  warning: { message: string; reminderIds: string[] } | null;
  initialSearch?: string;
  view?: 'list' | 'calendar';
}) {
  const [events, setEvents] = useState(serverEvents);
  const memory = useMemory();
  // A link with its own filters wins; otherwise carry on where the last visit left off.
  const [query, setQuery] = useState(() => {
    const params = new URLSearchParams(initialSearch);
    const asked = ['tab', 'search', 'sort', ...FILTER_KEYS].some((key) => params.has(key));
    return (!asked && memory?.query) || readQuery(initialSearch);
  });
  const [now, setNow] = useState(() => new Date(serverNow));
  const [openId, setOpenId] = useState(() => new URLSearchParams(initialSearch).get('event'));
  const [form, setForm] = useState<FormState>(() => (new URLSearchParams(initialSearch).has('add') ? {} : null));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [toast, setToast] = useState<Notice>(null);
  const [undo, setUndo] = useState<{ id: string } | null>(() => memory?.undo ?? null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => memory?.drafts ?? {}); // unsaved notes and tags
  const [banner, setBanner] = useState(warning);
  const [link, setLink] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const wide = useWide();
  const [month, setMonth] = useState(() => DateTime.fromISO(serverNow, { zone: userTz }).toFormat('yyyy-MM'));
  // The header holds the search box; without a header it stays on the page.
  const [searchSlot, setSearchSlot] = useState<Element | null>(null);
  useEffect(() => setSearchSlot(document.getElementById('header-search')), []);

  useEffect(() => {
    if (memory) Object.assign(memory, { query, drafts, undo });
  }, [memory, query, drafts, undo]);

  useEffect(() => setEvents(serverEvents), [serverEvents]);
  useEffect(() => setBanner(warning), [warning]);

  // Keep the address bar in step, so reload and back keep the view.
  useEffect(() => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value && value !== DEFAULT_QUERY[key as keyof Query]) params.set(key, value);
    }
    if (openId) params.set('event', openId);
    window.history.replaceState(null, '', params.size ? `?${params}` : window.location.pathname);
  }, [query, openId]);

  useEffect(() => {
    const add = () => setForm({});
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.closest?.('input, textarea, select, [contenteditable="true"]');
      if (typing || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        add();
      } else if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('eventry:add', add);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('eventry:add', add);
    };
  }, []);

  const refresh = useCallback(async () => {
    try {
      setEvents(await actions.listEvents());
      return true;
    } catch {
      return false;
    }
  }, [actions]);

  // Countdowns follow the server's clock. A tab seen again after sleep or
  // changes elsewhere also reloads the events.
  useEffect(() => {
    const offset = new Date(serverNow).getTime() - Date.now();
    const tick = () => setNow(new Date(Date.now() + offset));
    const seen = () => {
      if (document.visibilityState !== 'visible') return;
      tick();
      void refresh();
    };
    const timer = setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', seen);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', seen);
    };
  }, [serverNow, refresh]);

  const loadReminders = useCallback((id: string) => actions.listReminders(id), [actions]);

  /** Runs a change, then shows what the server really holds. */
  async function change(run: () => Promise<Result>, done?: (r: Extract<Result, { ok: true }>) => Notice) {
    const before = events; // restored if the change fails and the server can't be asked
    let failed = false;
    try {
      const result = await run();
      if (result.ok) {
        const notice = done?.(result);
        if (notice) setToast(notice);
      } else {
        failed = true;
        setToast({ message: result.message ?? Object.values(result.errors ?? {})[0] ?? 'That did not work.' });
      }
    } catch {
      failed = true;
      setToast({ message: 'Something went wrong. Try again.' });
    }
    if (!(await refresh())) {
      if (failed) setEvents(before);
      else setToast({ message: "Couldn't refresh. Reload the page." });
    }
  }

  const optimistic = (id: string, patch: Partial<EventRecord>) =>
    setEvents((list) => list.map((e) => (e.id === id ? { ...e, ...patch } : e)));

  const onStatus = (id: string, status: Status) => {
    setOpenId(id); // stay on it, even if a filter now hides its row
    optimistic(id, { status });
    void change(
      () => actions.setStatus(id, status),
      () => (status === 'registered' ? { message: "Nice. We'll stop the deadline reminders." } : null),
    );
  };
  const onReminder = (id: string, kind: ReminderKind, on: boolean) => {
    const current = events.find((e) => e.id === id)!.disabledReminders.filter((k) => k !== kind);
    optimistic(id, { disabledReminders: on ? current : [...current, kind] });
    void change(() => actions.setReminderEnabled(id, kind, on));
  };
  const onDelete = (id: string) => {
    setOpenId(null);
    setEvents((list) => list.filter((e) => e.id !== id));
    void change(() => actions.deleteEvent(id), () => {
      setUndo({ id });
      return null;
    });
  };
  const onUndo = (id: string) => {
    setUndo(null);
    void change(() => actions.restoreEvent(id));
  };
  const onEdit = (id: string) => {
    const event = events.find((e) => e.id === id);
    if (!event) return;
    setOpenId(wide ? id : null); // the panel stays on it; a dialog makes way for the form
    const draft = drafts[id];
    setForm({ event: draft ? { ...event, notes: draft.notes, tags: draft.tags.split(',') } : event });
  };
  const dropDraft = (id: string) => setDrafts(({ [id]: _, ...rest }) => rest);

  // Saves onto what the server holds now, so changes made elsewhere survive.
  const onSaveNotes = (id: string, draft: Draft) =>
    void change(
      async () => {
        const fresh = (await actions.listEvents()).find((e) => e.id === id);
        if (!fresh) return { ok: false, message: 'This event was deleted.' };
        const { status: _, ...rest } = fresh;
        return actions.updateEvent(id, { ...rest, notes: draft.notes, tags: draft.tags.split(',') });
      },
      () => {
        dropDraft(id);
        return { message: 'Notes saved.' };
      },
    );

  const update = (patch: Partial<Query>) => setQuery((q) => ({ ...q, ...patch }));
  const clear = () => setQuery((q) => ({ ...DEFAULT_QUERY, tab: q.tab, sort: q.sort }));

  const calendar = view === 'calendar';
  const today = DateTime.fromJSDate(now, { zone: userTz }).toFormat('yyyy-MM-dd');
  const scope = calendar ? { ...query, tab: 'all' as const } : query;
  const shown = queryEvents(events, scope, now);
  const grouped = query.sort === 'deadline';
  const sections = grouped
    ? GROUPS.map((name) => ({
        name,
        events: shown
          .filter((e) => groupOf(e, userTz, now) === name)
          .sort((a, b) => (name === 'Past' ? 0 : (keyDate(a, now) ?? '').localeCompare(keyDate(b, now) ?? ''))),
      })).filter((s) => s.events.length > 0)
    : [{ name: 'Events', events: shown }];

  // Wide screens always have something selected; phones open details on tap.
  const marks = calendar ? marksIn(shown, month) : [];
  const first = calendar ? (marks.find((m) => m.date >= today) ?? marks[0])?.eventId : sections[0]?.events[0]?.id;
  const open = events.find((e) => e.id === openId) ?? (wide ? events.find((e) => e.id === first) : undefined);
  const countries = [...new Set(events.map((e) => e.country).filter(Boolean))] as string[];
  const tags = [...new Set(events.flatMap((e) => e.tags))];
  const activeFilters = FILTER_KEYS.filter((k) => k !== 'type' && query[k]).length;
  const narrowed = activeFilters > 0 || !!query.type || !!query.search;
  const typeCount = (type: Query['type']) => queryEvents(events, { ...scope, type }, now).length;

  const filter = (key: (typeof FILTER_KEYS)[number], label: string, options: [string, string][]) => (
    <label className="field">
      <span>{label}</span>
      <select className="input" value={query[key] ?? ''} onChange={(e) => update({ [key]: e.target.value || undefined })}>
        <option value="">Any</option>
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>
  );

  function moveTab(e: React.KeyboardEvent, index: number) {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (index + step + TABS.length) % TABS.length;
    update({ tab: TABS[next][0] });
    (e.currentTarget.parentElement!.children[next] as HTMLElement).focus();
  }

  const search = (
    <input ref={searchRef} className="search" type="search" aria-label="Search events" placeholder="Search events"
      value={query.search} onChange={(e) => update({ search: e.target.value })} />
  );

  // Rendered inside the detail dialog when it is open: a modal covers the page.
  const notices = (
    <div className="toast-area" aria-live="polite">
      {toast && <Toast key={toast.message} message={toast.message} seconds={6} onClose={() => setToast(null)} />}
      {undo && (
        <Toast key={undo.id} message="Event deleted." seconds={10} onClose={() => setUndo(null)}
          action={{ label: 'Undo', run: () => onUndo(undo.id) }} />
      )}
    </div>
  );

  const modalDetail = !wide && !!open && !form;
  const detail = open && (wide || !form) && (
    <EventDetail key={open.id} event={open} userTz={userTz} now={now} wide={wide} loadReminders={loadReminders}
      onClose={() => setOpenId(null)} onEdit={onEdit} onStatus={onStatus} onDelete={onDelete} onReminder={onReminder}
      onCopy={(url) => {
        navigator.clipboard?.writeText(url).then(
          () => setToast({ message: 'Link copied.' }),
          () => setToast({ message: "Couldn't copy the link." }),
        );
      }}
      draft={drafts[open.id]} onDraft={(draft) => setDrafts((all) => ({ ...all, [open.id]: draft }))}
      onSaveNotes={(draft) => onSaveNotes(open.id, draft)} footer={notices} />
  );

  return (
    <>
      {banner && (
        <div className="callout banner" role="alert">
          <TriangleAlert size={20} aria-hidden />
          <span>{banner.message}</span>
          {banner.reminderIds.length > 0 && (
            <button type="button" className="link" onClick={() => {
              setBanner(null);
              void actions.dismissWarning(banner.reminderIds);
            }}>Dismiss</button>
          )}
        </div>
      )}

      <header className="page-head">
        <h1 className="h1">{calendar ? 'Calendar' : 'Your events'}</h1>
        {events.length > 0 && (
          <div className={`controls${calendar ? ' end' : ''}`}>
            {!searchSlot && search}
            {!calendar && (
              <div className="segmented" role="tablist" aria-label="When">
                {TABS.map(([value, label], i) => (
                  <button key={value} type="button" role="tab" aria-selected={query.tab === value}
                    tabIndex={query.tab === value ? 0 : -1} onClick={() => update({ tab: value })} onKeyDown={(e) => moveTab(e, i)}>
                    {label}
                  </button>
                ))}
              </div>
            )}
            <TypeMenu value={query.type} counts={typeCount} onChange={(type) => update({ type })} />
            <button type="button" className="dropdown-button" aria-haspopup="dialog" onClick={() => setFiltersOpen(true)}>
              <SlidersHorizontal size={16} aria-hidden />
              <span className="filters-label">Filters</span>
              {activeFilters > 0 && <span className="count">{activeFilters}</span>}
            </button>
          </div>
        )}
      </header>
      {searchSlot && events.length > 0 && createPortal(search, searchSlot)}

      {filtersOpen && (
        <Dialog title="Filters" onClose={() => setFiltersOpen(false)}>
          <div className="filters">
            <label className="field">
              <span>Sort by</span>
              <select className="input" value={query.sort} onChange={(e) => update({ sort: e.target.value as Query['sort'] })}>
                <option value="deadline">Deadline soonest</option>
                <option value="date">Event date</option>
                <option value="added">Recently added</option>
                <option value="name">Name</option>
              </select>
            </label>
            {filter('mode', 'Mode', MODES.map((m) => [m, MODE_LABEL[m]]))}
            {filter('cost', 'Cost', [['free', 'Free'], ['paid', 'Paid']])}
            {filter('status', 'Status', STATUSES.map((s) => [s, STATUS_LABEL[s]]))}
            {filter('country', 'Country', countries.map((c) => [c, c]))}
            {filter('tag', 'Tag', tags.map((t) => [t, t]))}
            {(['from', 'to'] as const).map((key) => (
              <label className="field" key={key}>
                <span>{key === 'from' ? 'Starts from' : 'Starts until'}</span>
                <input className="input" type="date" value={query[key] ?? ''}
                  onChange={(e) => update({ [key]: e.target.value || undefined })} />
              </label>
            ))}
          </div>
          <div className="form-actions">
            <button type="button" className="btn ghost" onClick={clear}>Reset</button>
            <button type="button" className="btn primary" onClick={() => setFiltersOpen(false)}>Done</button>
          </div>
        </Dialog>
      )}

      {events.length === 0 ? (
        <div className="empty panel-box">
          <CalendarPlus size={32} aria-hidden />
          <p>Your library is empty. Paste a link to start.</p>
          <form className="row wrap" onSubmit={(e) => { e.preventDefault(); setForm({ link }); }}>
            <input className="input" type="url" aria-label="Event link" placeholder="Paste an event link"
              value={link} onChange={(e) => setLink(e.target.value)} />
            <button type="submit" className="btn primary">Continue</button>
          </form>
          <button type="button" className="link" onClick={() => setForm({})}><Plus size={16} aria-hidden /> Add event without a link</button>
        </div>
      ) : (
        <div className="split">
          <div className="main-column">
            {calendar ? (
              <CalendarView events={shown} month={month} today={today} onMonth={setMonth} onOpen={setOpenId} />
            ) : shown.length === 0 ? (
              <div className="empty panel-box">
                {narrowed ? (
                  <>
                    <p>No events match these filters.</p>
                    <button type="button" className="btn secondary" onClick={clear}>Clear filters</button>
                  </>
                ) : (
                  <p>{query.tab === 'past' ? "Events you've attended will live here." : 'Nothing here yet.'}</p>
                )}
              </div>
            ) : (
              sections.map((section) => (
                <section key={section.name} className="group">
                  <h2 className={grouped ? 'group-title' : 'sr-only'}>{section.name}</h2>
                  <ul className="list" aria-label={section.name}>
                    {section.events.map((e) => (
                      <EventRow key={e.id} event={e} userTz={userTz} now={now} selected={wide && open?.id === e.id}
                        onOpen={setOpenId} onEdit={onEdit} />
                    ))}
                  </ul>
                </section>
              ))
            )}
          </div>
          {wide && detail}
        </div>
      )}

      {!wide && detail}

      {form && (
        <EventForm event={form.event} initialLink={form.link} userTz={userTz}
          onSubmit={async (input, options) => {
            const result = form.event
              ? await actions.updateEvent(form.event.id, input)
              : await actions.createEvent(input, options);
            if (!result.ok) await refresh(); // the event may be saved even without its reminders
            return result;
          }}
          onSaved={(result) => {
            if (form.event) dropDraft(form.event.id);
            setForm(null);
            setLink('');
            setToast({ message: result.message });
            void refresh();
          }}
          onClose={() => setForm(null)}
          onOpenDuplicate={(id) => {
            setForm(null);
            setOpenId(id);
          }} />
      )}

      {!modalDetail && notices}
    </>
  );
}
