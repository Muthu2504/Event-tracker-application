'use client';

import { DateTime } from 'luxon';
import { Check, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { toInstant } from '@/lib/domain/dates';
import { dayText } from '@/lib/domain/journey';
import { MAX_STEPS, suggestPlan } from '@/lib/domain/plan';
import type { EventRecord, PlanStep } from '@/lib/domain/types';
import { DateInput } from '@/components/ui/DateInput';

/** A few dated steps from now to the day the work is due. Optional, and never more than five. */
export function Plan({ event, userTz, now, onSave }: {
  event: EventRecord; userTz: string; now: Date; onSave: (steps: PlanStep[]) => Promise<boolean>;
}) {
  const id = useId();
  const steps = event.plan ?? [];
  const today = DateTime.fromJSDate(now, { zone: userTz }).toFormat('yyyy-MM-dd');
  const dayOf = (day: string) => (day === today ? 'Today' : dayText(toInstant(day, userTz, 'start'), userTz, now));
  const due = event.submissionDeadline!.slice(0, 10);
  const [draft, setDraft] = useState<PlanStep[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const change = (i: number, patch: Partial<PlanStep>) => { setError(''); setDraft((list) => list!.map((s, at) => (at === i ? { ...s, ...patch } : s))); };
  // The button that was pressed leaves, so the keyboard goes to the heading.
  const done = () => { setDraft(null); setError(''); title.current?.focus({ preventScroll: true }); };

  async function save() {
    const kept = draft!.filter((s) => s.text.trim());
    if (kept.some((s) => !/^\d{4}-\d{2}-\d{2}$/.test(s.by))) return setError('Each step needs a date.');
    if (kept.some((s) => s.by > due)) return setError(`The work is due ${dayOf(due).replace('Today', 'today')}. Each step has to be on or before that day.`);
    setBusy(true);
    const ok = await onSave(kept.map((s) => ({ ...s, text: s.text.trim() })).sort((a, b) => a.by.localeCompare(b.by)));
    setBusy(false);
    if (ok) done();
    else setError('Couldn’t save the plan. Try again.');
  }

  return (
    <section className="plan">
      <h2 className="sub-title" ref={title} tabIndex={-1}>Plan for submitting</h2>
      {draft ? (
        <>
          <ol className="plan-edit" aria-label="Steps">
            {draft.map((step, i) => (
              <li key={i}>
                <input className="input" aria-label={`Step ${i + 1}`} value={step.text} maxLength={80} autoComplete="off" onChange={(e) => change(i, { text: e.target.value })} />
                <div>
                  <label className="sr-only" htmlFor={`${id}-${i}`}>Date for step {i + 1}</label>
                  <DateInput id={`${id}-${i}`} label={`Date for step ${i + 1}`} value={step.by} today={today} invalid={!!error && !(step.by <= due)}
                  describedBy={error ? `${id}-error` : undefined} onChange={(by) => change(i, { by })} />
                </div>
                <button type="button" className="icon-btn" aria-label={`Remove step ${i + 1}`} data-tip="Remove" onClick={() => setDraft(draft.filter((_, at) => at !== i))}><X size={20} aria-hidden /></button>
              </li>
            ))}
          </ol>
          {draft.length < MAX_STEPS && <button type="button" className="text-btn" onClick={() => setDraft([...draft, { text: '', by: due, done: false }])}>Add a step</button>}
          {error && <p id={`${id}-error`} className="error-text" role="alert">{error}</p>}
          <div className="acts">
            <button type="button" className="btn main" disabled={busy} onClick={() => void save()}>Save plan</button>
            <button type="button" className="btn alt" onClick={done}>Cancel</button>
          </div>
        </>
      ) : steps.length ? (
        <>
          <ul className="plan-list">
            {steps.map((step, i) => (
              <li key={i} data-done={step.done || undefined}>
                <label>
                  <input type="checkbox" checked={step.done} onChange={(e) => void onSave(steps.map((s, at) => (at === i ? { ...s, done: e.target.checked } : s)))} />
                  <span className="tick-box" aria-hidden><Check size={16} strokeWidth={3} /></span>
                  <b>{step.text}</b>
                  <span className={!step.done && (step.by < today || step.by > due) ? 'late' : undefined}>
                    {step.by > due ? `${dayOf(step.by)}, after it’s due` : !step.done && step.by < today ? `Was ${dayOf(step.by)}` : dayOf(step.by)}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <button type="button" className="text-btn" onClick={() => setDraft(steps)}>Change plan</button>
        </>
      ) : (
        <>
          <p className="quiet">A few dated steps to get your work in on time. Home shows each one on its day.</p>
          <button type="button" className="btn alt" onClick={() => setDraft(suggestPlan(today, due))}>Make a plan</button>
        </>
      )}
    </section>
  );
}
