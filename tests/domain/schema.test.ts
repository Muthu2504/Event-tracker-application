import { describe, expect, it } from 'vitest';
import { eventInputSchema } from '@/lib/domain/schema';

const base = { title: 'Open Data Build', timezone: 'Asia/Kolkata' };
const messages = (input: unknown) => eventInputSchema.safeParse(input).error?.issues.map((i) => i.message) ?? [];

describe('eventInputSchema', () => {
  it('accepts a title alone and fills the rest', () => {
    const parsed = eventInputSchema.parse(base);
    expect(parsed).toMatchObject({ title: 'Open Data Build', sourceUrl: null, status: 'saved', tags: [] });
  });
  it('rejects an empty title', () => {
    expect(messages({ ...base, title: '   ' })).toContain('Add a title.');
  });
  it('turns blank form fields into null', () => {
    const parsed = eventInputSchema.parse({ ...base, sourceUrl: '', registrationClose: '', feeAmount: '' });
    expect(parsed).toMatchObject({ sourceUrl: null, registrationClose: null, feeAmount: null });
  });
  it.each(['javascript:alert(1)', 'ftp://x.com', 'eventry dot com'])('rejects the link %s', (sourceUrl) => {
    expect(messages({ ...base, sourceUrl })).toContain("That doesn't look like a link.");
    expect(messages({ ...base, imageUrl: sourceUrl })).toContain("That doesn't look like a link.");
  });
  it('rejects an end before the start', () => {
    expect(messages({ ...base, eventStart: '2027-03-20', eventEnd: '2027-03-19' }))
      .toContain('End date is before the start date.');
  });
  it('accepts a same-day event with only an end time', () => {
    expect(messages({ ...base, eventStart: '2027-03-20T10:00', eventEnd: '2027-03-20' })).toEqual([]);
  });
  it('rejects registration opening after it closes', () => {
    expect(messages({ ...base, registrationOpen: '2027-03-20', registrationClose: '2027-03-19' }))
      .toContain('Registration opens after it closes.');
  });
  it.each(['2027-02-30', '2027-3-1', 'next week'])('rejects the date %s', (registrationClose) => {
    expect(messages({ ...base, registrationClose })).toContain('Enter a valid date.');
  });
  it('rejects an unknown timezone', () => {
    expect(messages({ ...base, timezone: 'Mars/Base' })).toContain('Choose a valid timezone.');
  });
  it('trims and de-duplicates tags', () => {
    expect(eventInputSchema.parse({ ...base, tags: [' ux ', 'ux', ''] }).tags).toEqual(['ux']);
  });
});
