import { DateTime, IANAZone } from 'luxon';
import { z } from 'zod';
import { toInstant } from './dates';
import { EVENT_TYPES, FEE_TYPES, MODES, STATUSES } from './types';
import { isHttpUrl } from './url';

const blankToNull = (v: unknown) => (v === undefined || (typeof v === 'string' && v.trim() === '') ? null : v);
const optional = <T extends z.ZodTypeAny>(schema: T) => z.preprocess(blankToNull, schema.nullable());

const text = (max: number) => optional(z.string().trim().max(max, `Keep this under ${max} characters.`));
const link = optional(z.string().trim().max(2000, 'That link is too long.').refine(isHttpUrl, "That doesn't look like a link."));
const localDateTime = optional(
  z.string().refine(
    (v) => /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(v) && DateTime.fromISO(v, { zone: 'utc' }).isValid,
    'Enter a valid date.',
  ),
);

export const timezoneSchema = z.string().refine((v) => IANAZone.isValidZone(v), 'Choose a valid timezone.');

export const eventInputSchema = z
  .object({
    title: z.string().trim().min(1, 'Add a title.').max(300, 'Keep the title under 300 characters.'),
    sourceUrl: link,
    type: optional(z.enum(EVENT_TYPES)),
    organizer: text(200),
    description: text(10000),
    imageUrl: link,
    mode: optional(z.enum(MODES)),
    location: text(300),
    country: text(100),
    feeType: optional(z.enum(FEE_TYPES)),
    feeAmount: optional(z.coerce.number().nonnegative('The fee cannot be negative.')),
    currency: text(10),
    timezone: timezoneSchema,
    registrationOpen: localDateTime,
    registrationClose: localDateTime,
    submissionDeadline: localDateTime,
    resultDate: localDateTime,
    eventStart: localDateTime,
    eventEnd: localDateTime,
    status: z.enum(STATUSES).default('saved'),
    tags: z
      .array(z.string().trim().max(50, 'Keep each tag under 50 characters.'))
      .max(30, 'Use 30 tags at most.')
      .default([])
      .transform((tags) => [...new Set(tags.filter(Boolean))]),
    notes: text(10000),
  })
  .superRefine((v, ctx) => {
    const after = (from: string | null, to: string | null) =>
      !!from && !!to && toInstant(from, v.timezone, 'start') > toInstant(to, v.timezone, 'end');
    if (after(v.eventStart, v.eventEnd)) {
      ctx.addIssue({ code: 'custom', path: ['eventEnd'], message: 'End date is before the start date.' });
    }
    if (after(v.registrationOpen, v.registrationClose)) {
      ctx.addIssue({ code: 'custom', path: ['registrationOpen'], message: 'Registration opens after it closes.' });
    }
  });

export type EventInput = z.output<typeof eventInputSchema>;
