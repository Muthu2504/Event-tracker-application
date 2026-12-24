import type { EventRecord } from '@/lib/domain/types';

const COLUMNS: [string, (e: EventRecord) => unknown][] = [
  ['Title', (e) => e.title], ['Status', (e) => e.status], ['Link', (e) => e.sourceUrl], ['Type', (e) => e.type], ['Organiser', (e) => e.organizer],
  ['Registration opens', (e) => e.registrationOpen], ['Registration closes', (e) => e.registrationClose], ['Submission due', (e) => e.submissionDeadline],
  ['Starts', (e) => e.eventStart], ['Ends', (e) => e.eventEnd], ['Results', (e) => e.resultDate], ['Time zone', (e) => e.timezone],
  ['How it’s held', (e) => e.mode], ['Place', (e) => e.location], ['Country', (e) => e.country],
  ['Cost', (e) => e.feeType], ['Amount', (e) => e.feeAmount], ['Currency', (e) => e.currency],
  ['Description', (e) => e.description], ['Tags', (e) => e.tags.join(', ')], ['Notes', (e) => e.notes],
  ['Plan', (e) => (e.plan ?? []).map((s) => `${s.by} ${s.text}${s.done ? ' (done)' : ''}`).join('; ')],
  ['Picture', (e) => e.imageUrl], ['Added', (e) => e.createdAt.slice(0, 10)],
];

/** A spreadsheet would run a cell that begins with one of these as a formula. */
const cell = (value: unknown) => {
  const text = value == null ? '' : String(value);
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

/** Every event, one on each line, ready for Excel, Numbers or Google Sheets. */
export const eventsCsv = (events: EventRecord[]) => `\uFEFF${[
  COLUMNS.map(([name]) => cell(name)),
  ...[...events].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((e) => COLUMNS.map(([, of]) => cell(of(e)))),
].map((row) => row.join(',')).join('\r\n')}\r\n`;
