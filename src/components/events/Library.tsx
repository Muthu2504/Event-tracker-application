'use client';

import { CalendarPlus, Plus, SlidersHorizontal, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { queryEvents, tabCounts, type Query } from '@/lib/domain/query';
import { toInstant } from '@/lib/domain/dates';
import { EVENT_TYPES, MODES, STATUSES, type EventRecord, type ReminderKind, type Status } from '@/lib/domain/types';
import { isClosingSoon } from '@/lib/domain/urgency';
import type { Result } from '@/lib/server/events';
import { Dialog } from '@/components/ui/Dialog';
import { Toast } from '@/components/ui/Toast';
import type { EventActions } from './actions-type';
import { DeadlineChip, OfficialPageButton } from './chips';
import { EventCard } from './EventCard';
import { EventDetail, type Draft } from './EventDetail';
import { EventForm } from './EventForm';
import { MODE_LABEL, STATUS_LABEL, TYPE_LABEL } from './labels';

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

export function Library({
  events: serverEvents, userTz, now: serverNow, actions, warning, initialSearch = '',
}: {
  events: EventRecord[];
  userTz: string;
  now: string;
  actions: EventActions;
  warning: { message: string; reminderIds: string[] } | null;
  initialSearch?: string;
}) {
  const [events, setEvents] = useState(serverEvents);
  const [query, setQuery] = useState(() => readQuery(initialSearch));
  const [now, setNow] = useState(() => new Date(serverNow));
  const [openId, setOpenId] = useState(() => new URLSearchParams(initialSearch).get('event'));
  const [form, setForm] = useState<FormState>(() => (new URLSearchParams(initialSearch).has('add') ? {} : null));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [toast, setToast] = useState<Notice>(null);
  const [undo, setUndo] = useState<{ id: string } | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({}); // unsaved notes and tags
  const [banner, setBanner] = useState(warning);
  const [link, setLink] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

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
    setOpenId(null);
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

  const shown = queryEvents(events, query, now);
  const counts = tabCounts(events, now);
  const closing = events
    .filter((e) => isClosingSoon(e, now))
    .sort((a, b) =>
      toInstant(a.registrationClose!, a.timezone, 'end').getTime() - toInstant(b.registrationClose!, b.timezone, 'end').getTime());
  const open = events.find((e) => e.id === openId);
  const countries = [...new Set(events.map((e) => e.country).filter(Boolean))] as string[];
  const tags = [...new Set(events.flatMap((e) => e.tags))];
  const activeFilters = FILTER_KEYS.filter((k) => query[k]).length;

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

  // Rendered inside the detail panel when it is open: a modal covers the page.
  const notices = (
    <div className="toast-area" aria-live="polite">
      {toast && <Toast key={toast.message} message={toast.message} seconds={6} onClose={() => setToast(null)} />}
      {undo && (
        <Toast key={undo.id} message="Event deleted." seconds={10} onClose={() => setUndo(null)}
          action={{ label: 'Undo', run: () => onUndo(undo.id) }} />
      )}
    </div>
  );

  return (
    <>
      <header className="page-head">
        <h1 className="h1">Library</h1>
      </header>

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
        <>
          {closing.length > 0 && (
            <section className="closing" aria-label="Closing soon">
              <h2 className="h2">Closing soon</h2>
              <ul>
                {closing.map((e) => (
                  <li key={e.id} className="closing-item">
                    <DeadlineChip event={e} userTz={userTz} now={now} />
                    <button type="button" className="card-title title" onClick={() => setOpenId(e.id)}>{e.title}</button>
                    <OfficialPageButton url={e.sourceUrl} onAddLink={() => onEdit(e.id)} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="tabs" role="tablist" aria-label="When">
            {TABS.map(([value, label], i) => (
              <button key={value} type="button" role="tab" aria-selected={query.tab === value}
                tabIndex={query.tab === value ? 0 : -1} onClick={() => update({ tab: value })} onKeyDown={(e) => moveTab(e, i)}>
                {label}{' '}<span className="count">{counts[value]}</span>
              </button>
            ))}
          </div>

          <div className="toolbar">
            <input ref={searchRef} className="input search" type="search" aria-label="Search events" placeholder="Search ( / )"
              value={query.search} onChange={(e) => update({ search: e.target.value })} />
            <select className="input" aria-label="Sort by" value={query.sort}
              onChange={(e) => update({ sort: e.target.value as Query['sort'] })}>
              <option value="deadline">Deadline soonest</option>
              <option value="date">Event date</option>
              <option value="added">Recently added</option>
              <option value="name">Name</option>
            </select>
            <button type="button" className="btn secondary" aria-haspopup="dialog" onClick={() => setFiltersOpen(true)}>
              <SlidersHorizontal size={16} aria-hidden /> Filters{activeFilters > 0 && ` (${activeFilters})`}
            </button>
          </div>

          {filtersOpen && (
            <Dialog title="Filters" onClose={() => setFiltersOpen(false)}>
            <div className="filters">
              {filter('type', 'Type', EVENT_TYPES.map((t) => [t, TYPE_LABEL[t]]))}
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

          {shown.length === 0 ? (
            <div className="empty panel-box">
              {activeFilters > 0 || query.search ? (
                <>
                  <p>No events match these filters.</p>
                  <button type="button" className="btn secondary" onClick={clear}>Clear filters</button>
                </>
              ) : (
                <p>{query.tab === 'past' ? "Events you've attended will live here." : 'Nothing here yet.'}</p>
              )}
            </div>
          ) : (
            <div className="cards">
              {shown.map((e) => (
                <EventCard key={e.id} event={e} userTz={userTz} now={now}
                  onOpen={setOpenId} onEdit={onEdit} onStatus={onStatus} onDelete={onDelete} />
              ))}
            </div>
          )}
        </>
      )}

      {open && !form && (
        <EventDetail key={open.id} event={open} userTz={userTz} now={now} loadReminders={loadReminders}
          onClose={() => setOpenId(null)} onEdit={onEdit} onStatus={onStatus} onDelete={onDelete} onReminder={onReminder}
          draft={drafts[open.id]} onDraft={(draft) => setDrafts((all) => ({ ...all, [open.id]: draft }))}
          onSaveNotes={(draft) => onSaveNotes(open.id, draft)} footer={notices} />
      )}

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

      {!(open && !form) && notices}
    </>
  );
}
