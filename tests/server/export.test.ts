import { expect, it } from 'vitest';
import { eventsCsv } from '@/lib/server/export';
import { makeEvent } from '../fixtures';

it('writes every event as one line that a spreadsheet can open safely', () => {
  const csv = eventsCsv([
    makeEvent({ title: 'B "quoted", with comma', notes: 'two\nlines', createdAt: '2027-02-01T00:00:00.000Z', plan: [{ text: 'Concept', by: '2027-03-01', done: true }] }),
    makeEvent({ title: '=HYPERLINK("x")', createdAt: '2027-01-01T00:00:00.000Z' }),
  ]);
  const [head, first, ...rest] = csv.split('\r\n');
  expect(head.startsWith('\uFEFF"Title","Status","Link"')).toBe(true);
  expect(first.startsWith(`"'=HYPERLINK(""x"")"`)).toBe(true); // oldest first, and not a formula
  expect(rest.join()).toContain('"B ""quoted"", with comma"');
  expect(rest.join()).toContain('"2027-03-01 Concept (done)"');
});
