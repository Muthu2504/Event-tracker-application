'use client';

import { Check, ImagePlus, TriangleAlert } from 'lucide-react';
import { DateTime } from 'luxon';
import { useEffect, useId, useRef, useState } from 'react';
import { toInstant } from '@/lib/domain/dates';
import { closingDoubt, isOver, PASSED } from '@/lib/domain/doubts';
import { band, clockText, daysUntil } from '@/lib/domain/journey';
import { EVENT_TYPES, MODES, type EventRecord, type LocalDateTime } from '@/lib/domain/types';
import { isHttpUrl } from '@/lib/domain/url';
import type { Result } from '@/lib/server/events';
import type { LinkResult } from '@/lib/server/link-reader';
import type { PosterMode, PosterResult } from '@/lib/server/poster-reader';
import { Choices } from '@/components/ui/Choices';
import { Confirm } from '@/components/ui/Confirm';
import { DateInput } from '@/components/ui/DateInput';
import { Dialog } from '@/components/ui/Dialog';
import { Disclosure } from '@/components/ui/Disclosure';
import { MenuSelect } from '@/components/ui/MenuSelect';
import { readMessage, type Ask } from '@/lib/domain/message';
import type { PageInfo } from '@/lib/domain/page-info';
import { Art } from './Art';
import { MODE_LABEL, TYPE_LABEL } from './labels';
import { dropDraft, keepDraft, readDraft } from './draft';
import { readBefore, remember, shrink } from './poster';
import { zoneOptions } from './zones';

const DATE_FIELDS = [
  ['eventEnd', 'Ends'],
  ['registrationOpen', 'Registration opens'],
  ['submissionDeadline', 'Submission due'],
  ['resultDate', 'Results'],
] as const;

type Values = Record<string, string>;

/** Fields always visible; a problem anywhere else opens "More details". */
const MAIN_FIELDS = ['title', 'sourceUrl', 'registrationClose', 'eventStart'];

function initialValues(event: EventRecord | undefined, link: string, userTz: string): Values {
  const values: Values = {
    title: '', sourceUrl: link, type: '', organizer: '', description: '', imageUrl: '', mode: '', location: '',
    country: '', feeType: '', feeAmount: '', currency: 'INR', timezone: userTz, registrationClose: '',
    eventStart: '', eventEnd: '', registrationOpen: '', submissionDeadline: '', resultDate: '', notes: '', tags: '',
  };
  if (!event) return values;
  for (const key of Object.keys(values)) {
    const value = event[key as keyof EventRecord];
    if (value != null) values[key] = Array.isArray(value) ? value.join(', ') : String(value);
  }
  return values;
}

/** Fields a pasted page can fill, and how the note names them. */
type PageField = Exclude<keyof PageInfo, 'sources' | 'feeAmount' | 'currency'>;
const FROM_PAGE: [PageField, string][] = [
  ['title', 'title'], ['registrationClose', 'registration date'], ['submissionDeadline', 'submission date'], ['eventStart', 'dates'], ['eventEnd', 'dates'], ['location', 'place'], ['country', 'place'],
  ['organizer', 'organiser'], ['type', 'details'], ['mode', 'details'], ['description', 'details'], ['imageUrl', 'details'],
  ['feeType', 'cost'],
];
const PAGE_DATES = new Set<PageField>(['eventStart', 'eventEnd', 'registrationClose', 'submissionDeadline']);
const HIDDEN_FROM_PAGE = new Set<PageField>(['eventEnd', 'location', 'country', 'organizer', 'type', 'mode', 'description', 'imageUrl', 'submissionDeadline', 'feeType']);

/** A page's time in the time zone the form uses. */
const inZone = (value: string, tz: string) =>
  value.length > 16 ? DateTime.fromISO(value, { zone: tz }).toFormat("yyyy-MM-dd'T'HH:mm") : value;

/** Words rather than a link: a chat message, an email or a poster's text. */
const isMessage = (text: string) => text.trim().length >= 20 && /\s/.test(text.trim());

function sentence(parts: string[]) {
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** What came of a paste, in words and in the box under the field. */
type Reading = { state: 'idle' } | { state: 'cleared' } | { state: 'busy' | 'done' | 'nothing' | 'problem'; title: string; text: string };
const IDLE: Reading = { state: 'idle' };
const cannot = (title: string): Reading => ({ state: 'problem', title, text: 'Fill it in yourself below.' });

/** Said before anything is chosen, because a picture leaves the device and a message does not. */
const IDLE_HINT: Record<PosterMode, string> = {
  on: 'We’ll fill in what it says. Messages are read on your device. Pictures are sent to an AI service to be read.',
  sample: 'We’ll fill in what it says. Messages are read on your device. Pictures give sample details until AI is connected.',
  off: 'We’ll fill in what it says. Messages are read on your device.',
};

function ReadingBox({ id, reading, posters, onUndo }: { id: string; reading: Reading; posters: PosterMode; onUndo: () => void }) {
  return (
    <div id={id} role="status">
      {reading.state === 'idle' ? <p className="hint">{IDLE_HINT[posters]}</p> : reading.state === 'cleared' ? (
        <div className="reading" data-state="cleared">
          <div><b>Form cleared</b></div>
          <button type="button" className="text-btn" onClick={onUndo}>Undo</button>
        </div>
      ) : (
        <div key={reading.state} className="reading" data-state={reading.state}>
          {reading.state === 'busy' ? <span className="spinner" aria-hidden />
            : reading.state === 'done' ? <Check size={20} strokeWidth={2.5} aria-hidden /> : <TriangleAlert size={20} aria-hidden />}
          <div><b>{reading.title}</b><span>{reading.text}</span></div>
        </div>
      )}
    </div>
  );
}

/** Marks a field that a link or message filled, until it is changed. The box above says the same to a screen reader. */
const FilledMark = () => <span className="filled-mark" aria-hidden><Check size={14} strokeWidth={3} />Filled in</span>;

/** A date with an optional time, stored as one LocalDateTime string. */
function DateField({
  label, value, error, hint, doubt, wrong, filled, onChange,
}: {
  /** The doubt is that this date is wrong, so it stands out in red. */
  wrong?: boolean;
  /** Something to look at again. It never stops the save. */
  doubt?: React.ReactNode;
  filled?: boolean;
  label: string;
  hint?: string;
  value: LocalDateTime;
  error?: string;
  onChange: (v: LocalDateTime) => void;
}) {
  const id = useId();
  const [date, time = ''] = value.split('T');
  const join = (d: string, t: string) => (d ? (t ? `${d}T${t}` : d) : '');
  return (
    <div className="field" data-filled={(filled && !wrong) || undefined} data-wrong={(wrong && !error) || undefined}>
      <div className="field-head"><label htmlFor={id}>{label}</label>{filled && !wrong && <FilledMark />}</div>
      <DateInput id={id} label={label} value={date} time={time} timeOptional invalid={!!error}
        describedBy={[doubt && !error && `${id}-doubt`, (error || hint) && `${id}-note`].filter(Boolean).join(' ') || undefined} onChange={(d, t = '') => onChange(join(d, t))} />
      <div aria-live="polite">
        {doubt && !error && <div id={`${id}-doubt`} className="doubt"><TriangleAlert size={18} aria-hidden /><div>{doubt}</div></div>}
      </div>
      {(error || hint) && <p id={`${id}-note`} className={error ? 'error-text' : 'hint'}>{error || hint}</p>}
    </div>
  );
}

export function EventForm({
  event, initialLink = '', initialText = '', userTz, onReadLink, posters = 'off', onReadPoster, onSubmit, onSaved, onClose, onOpenDuplicate,
}: {
  event?: EventRecord;
  initialLink?: string;
  /** A link or message shared from another app, read as if it was pasted. */
  initialText?: string;
  userTz: string;
  onReadLink?: (link: string) => Promise<LinkResult>;
  posters?: PosterMode;
  onReadPoster?: (form: FormData) => Promise<PosterResult>;
  onSubmit: (input: unknown, options: { requestId: string; allowDuplicate?: boolean }) => Promise<Result>;
  onSaved: (result: Extract<Result, { ok: true }>) => void;
  onClose: () => void;
  onOpenDuplicate: (id: string) => void;
}) {
  const [values, setValues] = useState(() => initialValues(event, initialLink, userTz));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [duplicateId, setDuplicateId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [more, setMore] = useState(!!event);
  const busy = useRef(false);
  const [requestId, setRequestId] = useState(() => event?.id ?? crypto.randomUUID());
  const [start] = useState(() => JSON.stringify(values));
  const [asking, setAsking] = useState(false);
  // Closing by any route asks first, once something has been typed.
  const [blank] = useState(() => initialValues(undefined, '', userTz));
  const isBlank = JSON.stringify(values) === JSON.stringify(blank);
  const leave = () => (isBlank || JSON.stringify(values) === start ? close() : setAsking(true));
  const close = () => {
    if (!event) dropDraft();
    onClose();
  };
  // Kept on this device while it is typed, so a reload or a lost page does not lose it.
  const kept = useRef(false);
  useEffect(() => {
    if (event) return;
    if (!isBlank) {
      kept.current = true;
      keepDraft({ values, requestId });
    } else if (kept.current) {
      kept.current = false;
      dropDraft();
    }
  }, [event, isBlank, values, requestId]);
  const prefix = useId();

  // A pasted link fills in what the page says, only into fields that are still empty.
  const latest = useRef(values);
  latest.current = values;
  const lastRead = useRef('');
  // What a paste filled in and, for a date, where it came from. Shown until that date is changed.
  const [found, setFound] = useState<Record<string, { value: string; note?: string }>>({});
  const isFilled = (key: string) => !!values[key] && found[key]?.value === values[key];
  const foundNote = (key: string) => (isFilled(key) ? found[key].note : undefined);
  const hiddenFilled = [...HIDDEN_FROM_PAGE].filter(isFilled).length;
  const [reading, setReading] = useState<Reading>(IDLE);
  // A date a message named without saying what it is. Asked about, never filled in unseen.
  const [ask, setAsk] = useState<Ask | null>(null);
  // Goes up when the form is cleared, so a page still being read does not fill it again.
  const round = useRef(0);
  const undo = useRef<(() => void) | null>(null);
  const linkBox = useRef<HTMLTextAreaElement>(null);
  function clear() {
    const before = { values, found, ask, reading: reading.state === 'busy' ? IDLE : reading, link: reading.state === 'busy' ? '' : lastRead.current };
    undo.current = () => {
      setValues(before.values);
      setFound(before.found);
      setAsk(before.ask);
      setReading(before.reading);
      lastRead.current = before.link;
      linkBox.current?.focus();
    };
    round.current += 1;
    lastRead.current = '';
    latest.current = blank;
    setValues(blank);
    setFound({});
    setAsk(null);
    setErrors({});
    setProblem(null);
    setDuplicateId(null);
    setReading({ state: 'cleared' });
    linkBox.current?.focus();
  }
  /** Puts what was found into the empty fields, and returns their names for the note. */
  function fill(info: PageInfo, from: string) {
    const patch: Values = {};
    const notes: typeof found = {};
    const names: string[] = [];
    for (const [key, name] of FROM_PAGE) {
      const value = info[key];
      if (!value || latest.current[key]) continue;
      patch[key] = PAGE_DATES.has(key) ? inZone(value, latest.current.timezone) : value;
      const source = info.sources?.[key as keyof NonNullable<PageInfo['sources']>];
      const guess = PAGE_DATES.has(key) && value.length === 16 ? 'It gives no time zone, so this uses yours.' : '';
      notes[key] = { value: patch[key], note: source || guess ? `${source ?? `From ${from}.`} ${guess}`.trim() : undefined };
      if (key === 'feeType' && info.feeAmount) Object.assign(patch, { feeAmount: info.feeAmount, currency: info.currency ?? '' });
      if (!names.includes(name)) names.push(name);
    }
    latest.current = { ...latest.current, ...patch };
    setValues((v) => ({ ...v, ...patch }));
    setFound((all) => ({ ...all, ...notes }));
    return names;
  }
  function filledIn(names: string[], from: string, after = ''): Reading {
    const all = [...new Set(FROM_PAGE.map(([, name]) => name)), 'link'].filter((name) => names.includes(name)); // dates before details
    const list = sentence(all.length > 4 ? [...all.slice(0, 3), 'more'] : all);
    return { state: 'done', title: `Filled in from ${from}`, text: `${list[0].toUpperCase()}${list.slice(1)}. Check before you save.${after}` };
  }

  async function readPage(raw: string) {
    const link = raw.trim();
    if (event || !onReadLink || !isHttpUrl(link) || link === lastRead.current) return;
    lastRead.current = link;
    setAsk(null);
    setReading({ state: 'busy', title: 'Reading the page…', text: 'This takes a few seconds.' });
    const mine = round.current;
    const result = await onReadLink(link).catch((): LinkResult => ({ ok: false }));
    if (mine !== round.current) return;
    if (!result.ok) return setReading(cannot(result.notAllowed ? 'This site doesn’t allow automatic reading' : 'Couldn’t read that page'));
    const names = fill(result.info, 'the page');
    setReading(names.length ? filledIn(names, 'the page') : { state: 'nothing', title: 'Nothing new on that page', text: 'What you typed is unchanged.' });
  }

  /** A pasted message or email. It is read here in the browser; only a link in it is opened. */
  async function readText(text: string, typed = false) {
    const { info: { title, ...rest }, link, ask: date } = readMessage(text, new Date(), { dayFirst: !userTz.startsWith('America/') });
    // Only a name was typed here. It belongs in Title.
    if (typed && text.trim().length <= 80 && !/[.?,]$/.test(text.trim()) && !link && !date && !Object.keys(rest).some((key) => PAGE_DATES.has(key as PageField))) {
      if (latest.current.title) return notALink();
      latest.current = { ...latest.current, title: text.trim(), sourceUrl: '' };
      set('title', text.trim());
      set('sourceUrl', '');
      setAsk(null);
      return setReading({ state: 'done', title: 'Moved to Title', text: 'That looked like a name, not a link.' });
    }
    setAsk(date ? { value: inZone(date.value, latest.current.timezone), quote: date.quote } : null);
    // The field holds only a link; the message itself is not kept.
    set('sourceUrl', link ?? (isHttpUrl(latest.current.sourceUrl) ? latest.current.sourceUrl : ''));
    let names = fill(rest, 'your message');
    let from = 'your message';
    let after = '';
    if (link && onReadLink && link !== lastRead.current) {
      lastRead.current = link;
      setReading({ state: 'busy', title: 'Reading the link in your message…', text: 'This takes a few seconds.' });
      const mine = round.current;
      const result = await onReadLink(link).catch((): LinkResult => ({ ok: false }));
      if (mine !== round.current) return;
      if (result.ok) {
        const page = fill(result.info, 'the page');
        if (page.length) from = names.length ? 'your message and its link' : 'the link in your message';
        names = [...page, ...names];
      } else after = result.notAllowed ? ' The site in the link doesn’t allow automatic reading.' : ' Couldn’t read the link in it.';
    }
    // The page knows its own name better than a chat does.
    if (title) names = [...fill({ title }, 'your message'), ...names];
    const asking = date && !latest.current.eventStart;
    setReading(names.length ? filledIn(names, from, asking ? ` We also found a date to check under Starts.${after}` : after)
      : asking ? { state: 'nothing', title: 'Found a date', text: 'Check it under Starts.' }
      : Object.keys(rest).length || title ? { state: 'nothing', title: 'Nothing new in that message', text: 'What you typed is unchanged.' }
      : link ? cannot('Couldn’t read the link in that message') : cannot('Couldn’t find a name, date or link in that'));
  }

  const canReadPoster = !event && posters !== 'off' && !!onReadPoster;
  const picker = useRef<HTMLInputElement>(null);
  async function readPoster(file: File) {
    if (!canReadPoster || reading.state === 'busy') return;
    const mine = round.current;
    setReading({ state: 'busy', title: 'Reading your picture…', text: 'This can take up to half a minute.' });
    let result = readBefore(file);
    if (!result) {
      const picture = await shrink(file);
      if (mine !== round.current) return;
      if (!picture) return setReading({ state: 'problem', title: 'Couldn’t open that picture', text: 'Try a JPG or PNG, or a screenshot of it.' });
      const form = new FormData();
      form.set('picture', picture, 'poster.jpg');
      form.set('dayFirst', userTz.startsWith('America/') ? 'no' : 'yes');
      result = await onReadPoster!(form).catch((): PosterResult => ({ ok: false }));
      remember(file, result);
      if (mine !== round.current) return;
    }
    if (!result.ok) return setReading(cannot(result.limit ? 'You’ve reached today’s limit for pictures' : 'Couldn’t read that picture'));
    const names = fill(result.info, result.sample ? 'the sample' : 'your poster');
    if (result.link && !latest.current.sourceUrl) {
      lastRead.current = result.link; // printed on the poster; opened only when the person asks
      latest.current = { ...latest.current, sourceUrl: result.link };
      set('sourceUrl', result.link);
      names.push('link');
    }
    setReading(!names.length
      ? Object.keys(result.info).length ? { state: 'nothing', title: 'Nothing new in that picture', text: 'What you typed is unchanged.' } : cannot('Couldn’t find an event in that picture')
      : result.sample ? { state: 'nothing', title: 'Filled in with sample details', text: 'AI isn’t connected yet, so these are not from your picture.' }
      : filledIn(names, 'your poster', ' AI can misread a date.'));
  }

  // A picture can be dropped anywhere while the form is open. Without this the browser would leave the page to show it.
  const [dragging, setDragging] = useState(false);
  const zone = useRef<HTMLButtonElement>(null);
  const dropped = useRef<(files: File[]) => void>(() => {});
  dropped.current = (files) => {
    if (!canReadPoster || reading.state === 'busy' || !files.length) return;
    const picture = files.find((f) => f.type.startsWith('image/'));
    if (picture) void readPoster(picture);
    else setReading({ state: 'problem', title: 'That isn’t a picture', text: 'Use a JPG or PNG, or a screenshot of it.' });
  };
  useEffect(() => {
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    const over = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer!.dropEffect = canReadPoster ? 'copy' : 'none';
      setDragging(canReadPoster);
    };
    const leave = (e: DragEvent) => { if (!e.relatedTarget) setDragging(false); }; // out of the window
    const drop = (e: DragEvent) => {
      setDragging(false);
      if (!hasFiles(e)) return;
      e.preventDefault();
      dropped.current([...e.dataTransfer!.files]);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, [canReadPoster]);
  useEffect(() => {
    if (dragging) zone.current?.scrollIntoView?.({ block: 'nearest' });
  }, [dragging]);

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (initialLink) void readPage(initialLink);
    if (event) return;
    if (initialText) return leaveLink(initialText);
    // The form can be on screen before it works. What was typed or pasted by then is still in the fields.
    const early = document.getElementById(`${prefix}title`) as HTMLInputElement | null;
    if (early?.value && !values.title) {
      latest.current = { ...latest.current, title: early.value };
      set('title', early.value);
    }
    const pasted = linkBox.current?.value ?? '';
    if (pasted && pasted !== values.sourceUrl) return leaveLink(pasted);
    const draft = initialLink || early?.value ? null : readDraft();
    if (!draft) return;
    const back = { ...blank, ...draft.values };
    latest.current = back;
    lastRead.current = back.sourceUrl; // it was read the first time
    setValues(back);
    setRequestId(draft.requestId); // saved without an answer the first time, it is still one event
    setReading({ state: 'done', title: 'Back where you left off', text: 'This wasn’t saved yet. To start again, use Clear form.' });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for a link the form opened with
  }, []);

  const form = useRef<HTMLFormElement>(null);
  // After a failed save, start at the first field that needs attention.
  const [failed, setFailed] = useState(0);
  useEffect(() => {
    if (failed) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [failed]);

  const set = (key: string, value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors(({ [key]: _, ...rest }) => rest); // it is being fixed
  };

  const notALink = () => setErrors((all) => ({ ...all, sourceUrl: 'That isn’t a link. It should look like https://example.com.' }));

  /** Checks the link where it is typed, not at the end. */
  function leaveLink(raw: string) {
    let link = raw.trim();
    if (!link) return;
    if (!event && isMessage(link)) return void readText(link, !link.includes('\n')); // some phone keyboards paste as if typed
    if (!event && !/[/:@\\]|\w\.\w/.test(link) && /\p{L}{2}/u.test(link)) return void readText(link, true);
    if (!isHttpUrl(link) && /^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(link)) link = `https://${link}`;
    if (link !== values.sourceUrl) set('sourceUrl', link);
    if (isHttpUrl(link)) void readPage(link);
    else notALink();
  }

  async function save(allowDuplicate = false) {
    if (busy.current) return; // a double click or Enter saves once
    busy.current = true;
    setSaving(true);
    setProblem(null);
    setDuplicateId(null);
    try {
      // Status is left out so an edit keeps whatever it is now.
      const input = {
        ...values,
        tags: values.tags.split(','),
        feeAmount: values.feeType === 'paid' ? values.feeAmount.replace(/,/g, '') : '',
      };
      const result = await onSubmit(input, { requestId, allowDuplicate });
      if (result.ok) {
        if (!event) dropDraft();
        return onSaved(result);
      }
      // List errors arrive as "tags.0"; show them on the field.
      const found = Object.fromEntries(Object.entries(result.errors ?? {}).map(([k, v]) => [k.split('.')[0], v]));
      setErrors(found);
      if (Object.keys(found).length) setFailed((n) => n + 1);
      if (Object.keys(found).some((k) => !MAIN_FIELDS.includes(k))) setMore(true);
      setDuplicateId(result.duplicateId ?? null);
      setProblem(result.message ?? (result.errors ? 'Check the highlighted fields.' : null));
    } catch {
      setProblem("Couldn't save. Check your connection and try again.");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  const field = (key: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="field" data-filled={isFilled(key) || undefined}>
      <div className="field-head"><label htmlFor={`${prefix}${key}`}>{label}</label>{isFilled(key) && <FilledMark />}</div>
      <input id={`${prefix}${key}`} className="input" value={values[key]} aria-invalid={!!errors[key]}
        aria-describedby={errors[key] ? `${prefix}${key}-note` : undefined} onChange={(e) => set(key, e.target.value)} {...props} />
      {errors[key] && <p id={`${prefix}${key}-note`} className="error-text">{errors[key]}</p>}
    </div>
  );
  const select = (key: string, label: string, options: [string, string][]) => (
    <div className="field">
      <span aria-hidden>{label}</span>
      <MenuSelect block menuLabel={label} buttonLabel={`${label}: ${options.find(([v]) => v === values[key])?.[1] ?? values[key]}`}
        value={values[key]} options={() => options.map(([value, text]) => ({ value, text }))} onChange={(v) => set(key, v)}>
        {options.find(([v]) => v === values[key])?.[1] ?? values[key]}
      </MenuSelect>
      {errors[key] && <p className="error-text">{errors[key]}</p>}
    </div>
  );
  const choices = (key: string, label: string, options: string[][]) => (
    <div>
      <Choices optional label={label} value={values[key]} options={options} onChange={(v) => set(key, v)} />
      {errors[key] && <p className="error-text">{errors[key]}</p>}
    </div>
  );
  const area = (key: string, label: string) => (
    <div className="field" data-filled={isFilled(key) || undefined}>
      <div className="field-head"><label htmlFor={`${prefix}${key}`}>{label}</label>{isFilled(key) && <FilledMark />}</div>
      <textarea id={`${prefix}${key}`} className="input" rows={3} value={values[key]} aria-invalid={!!errors[key]}
        aria-describedby={errors[key] ? `${prefix}${key}-note` : undefined} onChange={(e) => set(key, e.target.value)} />
      {errors[key] && <p id={`${prefix}${key}-note`} className="error-text">{errors[key]}</p>}
    </div>
  );

  const linkNote = `${prefix}${errors.sourceUrl ? 'sourceUrl-note' : 'reading'}`;
  const linkField = event ? field('sourceUrl', 'Event link', {
    type: 'url', inputMode: 'url', placeholder: 'Paste a link', autoComplete: 'off', onBlur: (e) => leaveLink(e.currentTarget.value),
  }) : (
    <div className="field">
      <label htmlFor={`${prefix}sourceUrl`}>Event link or message</label>
      {/* Several lines, so a pasted message keeps its lines. */}
      <textarea ref={linkBox} id={`${prefix}sourceUrl`} className="input one-line" rows={1} value={values.sourceUrl} placeholder={reading.state === 'done' ? 'Paste another link or message' : 'Paste a link, message or email'}
        autoComplete="off" autoCapitalize="none" spellCheck={false} data-autofocus aria-invalid={!!errors.sourceUrl} aria-describedby={linkNote}
        onChange={(e) => set('sourceUrl', e.target.value)}
        onPaste={(e) => {
          const picture = canReadPoster && [...(e.clipboardData.files ?? [])].find((f) => f.type.startsWith('image/'));
          if (picture) {
            e.preventDefault();
            return void readPoster(picture);
          }
          const text = e.clipboardData.getData('text');
          if (!isMessage(text)) return void readPage(text);
          e.preventDefault();
          void readText(text);
        }}
        onBlur={(e) => leaveLink(e.currentTarget.value)}
        // Enter reads what is there; saving a half-filled form is never what it meant here.
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); leaveLink(e.currentTarget.value); } }} />
      {errors.sourceUrl && <p id={`${prefix}sourceUrl-note`} className="error-text">{errors.sourceUrl}</p>}
      {canReadPoster && (<>
        <button ref={zone} type="button" className="drop-zone" data-over={dragging || undefined} disabled={reading.state === 'busy'} onClick={() => picker.current?.click()}>
          <ImagePlus size={24} aria-hidden />
          <span><b>{dragging ? 'Drop it to fill in the form' : 'Use a poster or screenshot'}</b><small>Drop it here, paste it or choose a file</small></span>
        </button>
        <input ref={picker} type="file" accept="image/*" hidden aria-label="Poster or screenshot" onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ''; // so the same one can be chosen again
          if (file) void readPoster(file);
        }} />
      </>)}
    </div>
  );

  // The picture shows what the card will look like, in the colour of the time that is left.
  const first = [values.registrationClose, values.submissionDeadline, values.eventStart]
    .find((v) => /^\d{4}-\d{2}-\d{2}/.test(v) && DateTime.fromISO(v).isValid);
  const tone = first && !isOver(values.eventStart, values.eventEnd, values.timezone, new Date()) && DateTime.local().setZone(values.timezone).isValid ? band(daysUntil(toInstant(first, values.timezone, 'end'), new Date(), userTz)) : 'later';
  const title = values.title.trim() || 'Your event';
  // An event kept as a record is not questioned every time it is edited.
  const sameDates = !!event && values.registrationClose === (event.registrationClose ?? '') && values.eventStart === (event.eventStart ?? '') && values.eventEnd === (event.eventEnd ?? '');
  const over = !sameDates && isOver(values.eventStart, values.eventEnd, values.timezone, new Date());
  const closing = sameDates || over ? undefined : closingDoubt(values.registrationClose, values.eventStart, values.timezone, new Date());
  // The question goes away once it is answered, so the keyboard moves to the date it was about.
  const toDate = (button: HTMLElement) => button.closest('.field')?.querySelector('input')?.focus();
  const askDay = ask && !values.eventStart && toInstant(ask.value, values.timezone, 'start');
  const askText = askDay && `${DateTime.fromJSDate(askDay, { zone: values.timezone }).setLocale('en-GB').toFormat('ccc d LLL yyyy').replace('Sept', 'Sep')}${ask.value.length > 10 ? `, ${clockText(askDay, values.timezone)}` : ''}`;

  return (<>
    <Dialog title={event ? 'Edit event' : 'Add event'} onClose={leave} action={!event && !isBlank && <button type="button" className="text-btn" onClick={clear}>Clear form</button>} aside={
      <div className="preview" data-tone={tone} aria-hidden="true">
        <p>{title}</p>
        <Art title={title} tone={tone} imageUrl={isHttpUrl(values.imageUrl) ? values.imageUrl : null} />
      </div>
    } footer={
      <div className="dialog-foot">
        <button type="button" className="btn alt" onClick={leave}>Cancel</button>
        <button type="submit" form={`${prefix}form`} className="btn main" disabled={saving}>{saving ? 'Saving…' : 'Save event'}</button>
      </div>
    }>
      <form ref={form} id={`${prefix}form`} className="form" noValidate
        onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <div>
          {linkField}
          {!event && <ReadingBox id={`${prefix}reading`} posters={posters} reading={reading.state === 'cleared' && !isBlank ? IDLE
            // Said at the top, where they are looking. The date itself can be out of sight.
            : reading.state === 'done' && over && isFilled('eventStart') ? { ...reading, state: 'problem', title: 'This event is already over', text: `${reading.title}. Check the date, or save it as a record.` } : reading} onUndo={() => undo.current?.()} />}
        </div>
        {field('title', 'Title', { required: true, autoComplete: 'off', ...(event ? { 'data-autofocus': true } : {}) } as React.InputHTMLAttributes<HTMLInputElement>)}
        <DateField label="Registration closes" value={values.registrationClose} error={errors.registrationClose} doubt={closing} wrong={!!closing} filled={isFilled('registrationClose')}
          hint={over || values.registrationClose || values.submissionDeadline ? foundNote('registrationClose')
            : isFilled('eventStart') ? 'No closing date found. Leave it empty and we’ll email you before it starts.'
            : 'Not sure? Leave it empty and we’ll email you before it starts.'}
          onChange={(v) => set('registrationClose', v)} />
        <DateField label="Starts" value={values.eventStart} error={errors.eventStart} hint={foundNote('eventStart')} filled={isFilled('eventStart')} onChange={(v) => set('eventStart', v)} wrong={over}
          doubt={over ? <p>{PASSED}</p> : askText && ask && <>
            <p>We found {askText}. Is this when it starts?</p>
            <p className="hint">From your message: “{ask.quote}”.</p>
            <div className="doubt-acts">
              <button type="button" className="text-btn" onClick={(e) => {
                toDate(e.currentTarget);
                set('eventStart', ask.value);
                setFound((all) => ({ ...all, eventStart: { value: ask.value, note: `From your message: “${ask.quote}”.` } }));
                setAsk(null);
              }}>Yes, use it</button>
              <button type="button" className="text-btn" onClick={(e) => { toDate(e.currentTarget); setAsk(null); }}>No</button>
            </div>
          </>} />

        <Disclosure className="more-details" title={<span>More details{hiddenFilled > 0 && <span className="filled-mark"><Check size={14} strokeWidth={3} aria-hidden />{hiddenFilled} filled in</span>}</span>} open={more} onOpenChange={setMore}>
          <div className="form">
            {DATE_FIELDS.map(([key, label]) => (
              <DateField key={key} label={label} value={values[key]} error={errors[key]} hint={foundNote(key)} filled={isFilled(key)} onChange={(v) => set(key, v)} />
            ))}
            {select('timezone', 'Time zone of these dates', zoneOptions(values.timezone).map((z): [string, string] => [z, z.replaceAll('_', ' ')]))}
            {choices('mode', 'How it’s held', MODES.map((m) => [m, MODE_LABEL[m]]))}
            <div className="two-up">
              {field('location', 'Place')}
              {field('country', 'Country')}
            </div>
            {choices('feeType', 'Cost', [['free', 'Free'], ['paid', 'Paid']])}
            {values.feeType === 'paid' && (
              <div className="two-up">
                {field('feeAmount', 'Amount', { inputMode: 'decimal' })}
                {field('currency', 'Currency')}
              </div>
            )}
            {choices('type', 'Type', EVENT_TYPES.map((t) => [t, TYPE_LABEL[t]]))}
            {field('organizer', 'Organiser')}
            {area('description', 'Description')}
            {field('imageUrl', 'Picture link', { type: 'url' })}
            {field('tags', 'Tags, separated by commas')}
            {area('notes', 'Notes')}
          </div>
        </Disclosure>

        <div aria-live="polite">
          {duplicateId && (
            <div className="callout">
              <TriangleAlert size={20} aria-hidden />
              <span>You already saved this link.</span>
              <button type="button" className="text-btn" onClick={() => onOpenDuplicate(duplicateId)}>Open it</button>
              <button type="button" className="text-btn" onClick={() => void save(true)}>Save anyway</button>
            </div>
          )}
          {problem && <p className="error-text">{problem}</p>}
        </div>
      </form>
    </Dialog>
    {asking && (
      <Confirm title={event ? 'Discard your changes?' : 'Discard this event?'} yes="Discard" no="Keep editing" onNo={() => setAsking(false)} onYes={close}>
        {event ? 'The event stays as it was before you opened it.' : 'It isn’t saved yet, so what you added will be lost.'}
      </Confirm>
    )}
  </>);
}
