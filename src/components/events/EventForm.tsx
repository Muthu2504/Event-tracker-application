'use client';

import { TriangleAlert } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { EVENT_TYPES, MODES, type EventRecord, type LocalDateTime } from '@/lib/domain/types';
import type { Result } from '@/lib/server/events';
import { Choices } from '@/components/ui/Choices';
import { DateInput } from '@/components/ui/DateInput';
import { Dialog } from '@/components/ui/Dialog';
import { TimeInput } from '@/components/ui/TimeInput';
import { MODE_LABEL, TYPE_LABEL } from './labels';
import { zoneOptions } from './zones';

const DATE_FIELDS = [
  ['eventStart', 'Event starts'],
  ['eventEnd', 'Event ends'],
  ['registrationOpen', 'Registration opens'],
  ['submissionDeadline', 'Submission deadline'],
  ['resultDate', 'Results'],
] as const;

type Values = Record<string, string>;

/** Fields always visible; a problem anywhere else opens "More details". */
const MAIN_FIELDS = ['title', 'sourceUrl', 'registrationClose'];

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

/** A date with an optional time, stored as one LocalDateTime string. */
function DateField({
  label, value, error, onChange,
}: {
  label: string;
  value: LocalDateTime;
  error?: string;
  onChange: (v: LocalDateTime) => void;
}) {
  const id = useId();
  const [date, time = ''] = value.split('T');
  const join = (d: string, t: string) => (d ? (t ? `${d}T${t}` : d) : '');
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="date-pair">
        <DateInput id={id} label={label} value={date} invalid={!!error} onChange={(d) => onChange(join(d, time))} />
        <TimeInput value={time} aria-label={`${label} time (optional)`} placeholder="Time" disabled={!date}
          onChange={(t) => onChange(join(date, t))} />
      </div>
      {error && <p className="error-text">{error}</p>}
    </div>
  );
}

export function EventForm({
  event, initialLink = '', userTz, onSubmit, onSaved, onClose, onOpenDuplicate,
}: {
  event?: EventRecord;
  initialLink?: string;
  userTz: string;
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
  const [requestId] = useState(() => event?.id ?? crypto.randomUUID());
  const prefix = useId();

  const set = (key: string, value: string) => setValues((v) => ({ ...v, [key]: value }));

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
      if (result.ok) return onSaved(result);
      // List errors arrive as "tags.0"; show them on the field.
      const found = Object.fromEntries(Object.entries(result.errors ?? {}).map(([k, v]) => [k.split('.')[0], v]));
      setErrors(found);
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
    <div className="field">
      <label htmlFor={`${prefix}${key}`}>{label}</label>
      <input id={`${prefix}${key}`} className="input" value={values[key]} aria-invalid={!!errors[key]}
        onChange={(e) => set(key, e.target.value)} {...props} />
      {errors[key] && <p className="error-text">{errors[key]}</p>}
    </div>
  );
  const select = (key: string, label: string, options: [string, string][]) => (
    <div className="field">
      <label htmlFor={`${prefix}${key}`}>{label}</label>
      <select id={`${prefix}${key}`} className="input" value={values[key]} aria-invalid={!!errors[key]} onChange={(e) => set(key, e.target.value)}>
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
      {errors[key] && <p className="error-text">{errors[key]}</p>}
    </div>
  );
  const choices = (key: string, label: string, options: string[][]) => (
    <div>
      <Choices label={label} value={values[key]} options={[['', 'Not set'], ...options]} onChange={(v) => set(key, v)} />
      {errors[key] && <p className="error-text">{errors[key]}</p>}
    </div>
  );
  const area = (key: string, label: string) => (
    <div className="field">
      <label htmlFor={`${prefix}${key}`}>{label}</label>
      <textarea id={`${prefix}${key}`} className="input" rows={3} value={values[key]} aria-invalid={!!errors[key]} onChange={(e) => set(key, e.target.value)} />
      {errors[key] && <p className="error-text">{errors[key]}</p>}
    </div>
  );

  return (
    <Dialog title={event ? 'Edit event' : 'Add event'} onClose={onClose}>
      <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
        {field('title', 'Title', { 'data-autofocus': true, required: true } as React.InputHTMLAttributes<HTMLInputElement>)}
        {field('sourceUrl', 'Event link', { type: 'url', inputMode: 'url', placeholder: 'Paste an event link' })}
        <DateField label="Registration closes" value={values.registrationClose} error={errors.registrationClose}
          onChange={(v) => set('registrationClose', v)} />
        {!values.registrationClose && (
          <p className="hint">Add a deadline to get reminders.</p>
        )}

        <details className="more-details" open={more} onToggle={(e) => setMore(e.currentTarget.open)}>
          <summary>More details</summary>
          <div className="form">
            <section>
              <h3>About</h3>
              {choices('type', 'Type', EVENT_TYPES.map((t) => [t, TYPE_LABEL[t]]))}
              {field('organizer', 'Organizer')}
              {area('description', 'Description')}
            </section>
            <section>
              <h3>Where and cost</h3>
              {choices('mode', 'Mode', MODES.map((m) => [m, MODE_LABEL[m]]))}
              <div className="two-up">
                {field('location', 'Location')}
                {field('country', 'Country')}
              </div>
              {choices('feeType', 'Fee', [['free', 'Free'], ['paid', 'Paid']])}
              {values.feeType === 'paid' && (
                <div className="two-up">
                  {field('feeAmount', 'Amount', { inputMode: 'decimal' })}
                  {field('currency', 'Currency')}
                </div>
              )}
            </section>
            <section>
              <h3>Other dates</h3>
              {DATE_FIELDS.map(([key, label]) => (
                <DateField key={key} label={label} value={values[key]} error={errors[key]} onChange={(v) => set(key, v)} />
              ))}
              {select('timezone', 'Timezone of these dates', zoneOptions(values.timezone).map((z): [string, string] => [z, z]))}
            </section>
            <section>
              <h3>Extras</h3>
              {field('imageUrl', 'Cover image link', { type: 'url' })}
              {field('tags', 'Tags, separated by commas')}
              {area('notes', 'Notes')}
            </section>
          </div>
        </details>

        <div aria-live="polite">
          {duplicateId && (
            <div className="callout">
              <TriangleAlert size={16} aria-hidden />
              <span>You already saved this link.</span>
              <button type="button" className="link" onClick={() => onOpenDuplicate(duplicateId)}>Open</button>
              <button type="button" className="link" onClick={() => void save(true)}>Save anyway</button>
            </div>
          )}
          {problem && <p className="error-text">{problem}</p>}
        </div>

        <div className="form-actions">
          <button type="button" className="btn secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary" disabled={saving}>{saving ? 'Saving…' : 'Save event'}</button>
        </div>
      </form>
    </Dialog>
  );
}
