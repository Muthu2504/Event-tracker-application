import { DateTime } from 'luxon';
import { stepsOf } from './journey';
import type { EventRecord, PlanStep } from './types';

export const MAX_STEPS = 5;

/** Whether there is a submission ahead to plan for: they are in, or there is nothing to register for. */
export const canPlan = (event: EventRecord, now: Date) => stepsOf(event, now).some((s) => s.kind === 'due');

/** Works backwards from the day it is due. Fewer steps when there is less time. Both are 'yyyy-MM-dd'. */
export function suggestPlan(today: string, due: string): PlanStep[] {
  const start = DateTime.fromISO(today, { zone: 'utc' });
  const days = Math.max(0, Math.round(DateTime.fromISO(due, { zone: 'utc' }).diff(start, 'days').days));
  const steps: [string, number][] = days >= 6
    ? [['Research', days * 0.2], ['Concept', days * 0.4], ['Design', days - 2], ['Export and check', days - 1], ['Submit', days]]
    : days >= 3 ? [['Concept', 1], ['Design', days - 1], ['Submit', days]]
    : days >= 1 ? [['Design', days - 1], ['Submit', days]] : [['Submit', 0]];
  return steps.map(([text, after]) => ({ text, by: start.plus({ days: Math.round(after) }).toFormat('yyyy-MM-dd'), done: false }));
}

/** The one step to show on Home: the first that is due today or late, across every event. */
export function stepForToday(events: EventRecord[], now: Date, tz: string): { event: EventRecord; index: number; step: PlanStep; late: boolean } | null {
  const today = DateTime.fromJSDate(now, { zone: tz }).toFormat('yyyy-MM-dd');
  return events
    .filter((event) => event.plan?.length && canPlan(event, now))
    .flatMap((event) => event.plan!.map((step, index) => ({ event, index, step, late: step.by < today })))
    .filter(({ step }) => !step.done && step.by <= today)
    .sort((a, b) => a.step.by.localeCompare(b.step.by))[0] ?? null;
}
