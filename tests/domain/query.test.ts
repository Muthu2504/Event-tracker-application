import { describe, expect, it } from 'vitest';
import { queryEvents, tabCounts, type Query } from '@/lib/domain/query';
import { makeEvent } from '../fixtures';

const now = new Date('2027-03-12T10:00:00+05:30');
const events = [
  makeEvent({ id: 'late', title: 'Zeta', registrationClose: '2027-04-01', eventStart: '2027-04-10', createdAt: '2027-01-03T00:00:00Z', type: 'hackathon', mode: 'online', feeType: 'free', country: 'India', tags: ['ux'] }),
  makeEvent({ id: 'soon', title: 'beta', registrationClose: '2027-03-14', eventStart: '2027-05-01', createdAt: '2027-01-02T00:00:00Z', organizer: 'Studio North', status: 'registered', feeType: 'paid' }),
  makeEvent({ id: 'closed', title: 'Alpha', registrationClose: '2027-03-01', eventStart: '2027-03-20', createdAt: '2027-01-01T00:00:00Z', notes: 'ask about travel' }),
  makeEvent({ id: 'undated', title: 'Gamma', createdAt: '2027-01-04T00:00:00Z' }),
  makeEvent({ id: 'old', title: 'Delta', eventStart: '2027-02-01', createdAt: '2027-01-05T00:00:00Z' }),
];
const run = (q: Partial<Query>) =>
  queryEvents(events, { tab: 'all', search: '', sort: 'deadline', ...q }, now).map((e) => e.id);

describe('queryEvents', () => {
  it('sorts open deadlines first, then by start date, undated last', () => {
    expect(run({ tab: 'upcoming' })).toEqual(['soon', 'late', 'closed', 'undated']);
  });
  it('sorts by event date, newest added, and name', () => {
    expect(run({ sort: 'date' })).toEqual(['old', 'closed', 'late', 'soon', 'undated']);
    expect(run({ sort: 'added' })).toEqual(['old', 'undated', 'late', 'soon', 'closed']);
    expect(run({ sort: 'name' })).toEqual(['closed', 'soon', 'old', 'undated', 'late']);
  });
  it.each([
    ['title', 'ZETA', ['late']],
    ['organizer', 'north', ['soon']],
    ['tag', 'UX', ['late']],
    ['notes', 'travel', ['closed']],
  ])('searches %s without case', (_field, search, ids) => {
    expect(run({ search })).toEqual(ids);
  });
  it('filters', () => {
    expect(run({ type: 'hackathon' })).toEqual(['late']);
    expect(run({ mode: 'online' })).toEqual(['late']);
    expect(run({ cost: 'paid' })).toEqual(['soon']);
    expect(run({ status: 'registered' })).toEqual(['soon']);
    expect(run({ country: 'india' })).toEqual(['late']);
    expect(run({ tag: 'ux' })).toEqual(['late']);
    expect(run({ from: '2027-03-15', to: '2027-04-10' })).toEqual(['late', 'closed']);
  });
  it('counts each tab', () => {
    expect(tabCounts(events, now)).toEqual({ upcoming: 4, ongoing: 0, past: 1, all: 5 });
  });
});
