import { describe, expect, it } from 'vitest';
import { linesOf, readText } from '@/lib/domain/page-text';

const now = new Date('2026-12-23T06:00:00Z');
const read = (html: string, start?: string) => readText(linesOf(html, (t) => t.replace(/&nbsp;/g, ' ')), now, start);
const closes = (html: string, start?: string) => read(html, start).registrationClose?.value;

describe('the registration deadline', () => {
  it.each([
    ['Register by 12 January, 6 PM', '2027-01-12T18:00'],
    ['Registration closes on Monday, 11th January 2027', '2027-01-11'],
    ['Registrations close: Jan 12, 2027 at 11:59 PM IST', '2027-01-12T23:59+05:30'],
    ['Last date to apply is 2027-01-12', '2027-01-12'],
    ['Last date for registration – 25/01/2027', '2027-01-25'],
    ['Application deadline: 6 PM on 12 Jan 2027', '2027-01-12T18:00'],
    ['Applications due January 12 – 6:30 p.m. PT', '2027-01-12T18:30-08:00'],
    ['Apply before 12 Jan 2027, 23:59 AoE', '2027-01-12T23:59-12:00'],
    ['Register before 22 January 2027', '2027-01-21'],
    ['Apply before Friday, 1 January 2027', '2026-12-31'],
    ['Apply on or before 22 January 2027', '2027-01-22'],
    ['Register before 5 PM on 22 January 2027', '2027-01-22T17:00'],
    ['Register before 22 January 2027. Last date to register: 22 January 2027', '2027-01-22'],
    ['RSVP by 12 Jan 2027, 17:00 (GMT+5:30)', '2027-01-12T17:00+05:30'],
    ['The registration will be closed on 12th January 2027 by 5 pm', '2027-01-12T17:00'],
    ['Sign-ups close 12 January midnight', '2027-01-12T23:59'],
  ])('%s', (text, value) => expect(closes(`<p>${text}</p>`)).toBe(value));

  it('reads across tags and from a list of names and dates, with the words it used', () => {
    expect(closes('<p><b>Register</b> by <span>12&nbsp;January 2027</span></p>')).toBe('2027-01-12');
    const list = '<dl><dt>Registration opens</dt><dd>1 Jan 2027</dd><dt>Registration closes:</dt><dd>12 Jan 2027</dd></dl>';
    expect(read(list).registrationClose).toEqual({ value: '2027-01-12', quote: 'Registration closes: 12 Jan 2027' });
    expect(read('<p>Hurry! Register by 12 January, 6 PM. Fee ₹500.</p>').registrationClose!.quote).toBe('Register by 12 January, 6 PM');
  });

  it('is left empty rather than guessed', () => {
    for (const text of [
      'Registration closes soon. Event on 12 January 2027',
      'Registration closes soon for the 12 January 2027 event',
      'Registration closes 3/4/2027', // March or April
      'Registration closes 31 February 2027',
      'Early bird registration ends 5 January 2027',
      'Abstract registration deadline: 5 January 2027',
      'Registration opens 5 January 2027',
      'Register by email',
    ]) expect(closes(`<p>${text}</p>`), text).toBeUndefined();
  });

  it('is left empty when the page gives two', () => {
    expect(closes('<p>Registration closes 12 Jan 2027</p><p>Registration closes 14 Jan 2027</p>')).toBeUndefined();
    expect(closes('<p>Registration closes 12 Jan 2027</p><p>Register by 12 January 2027, 6 PM</p>')).toBe('2027-01-12T18:00');
  });

  it('is not taken from the next item of a list that puts dates first', () => {
    const list = ['Timeline', '5 Jan 2027', 'Registration opens', '12 Jan 2027', 'Registration closes', '20 Jan 2027', 'Event starts'];
    expect(closes(list.map((l) => `<li>${l}</li>`).join(''))).toBeUndefined();
  });

  it('finds the year from the event, or the coming months', () => {
    expect(closes('<p>Register by 20 December</p>', '2027-01-10')).toBe('2026-12-20');
    expect(closes('<p>Register by 20 December</p>')).toBeUndefined(); // three days ago, or a year away
    expect(closes('<p>Register by 12 January 2027</p>', '2027-01-05')).toBeUndefined(); // after it starts
  });

  it('spots a site that lists its registration period as the event', () => {
    const facts = readText(['Registration Deadline:', '12 January 2027'], now, '2026-11-25', '2027-01-12');
    expect(facts).toMatchObject({ registrationClose: { value: '2027-01-12' }, periodIsRegistration: true });
  });

  it('ignores scripts, styles and comments, even broken ones', () => {
    expect(closes('<script>"Register by 12 January 2027"</script><!-- Register by 13 January 2027 --><p>Hi</p>')).toBeUndefined();
    expect(closes('<p>Register by 12 January 2027</p><script>never closed')).toBe('2027-01-12');
  });

  it('stays quick on a hostile page', () => {
    const at = performance.now();
    read(`${'<script'.repeat(50_000)}${'Registration closes on on on '.repeat(20_000)}`);
    read('Registration closes , , , '.repeat(40_000));
    expect(performance.now() - at).toBeLessThan(2000);
  });
});

describe('the other facts', () => {
  it('reads when it starts and ends', () => {
    expect(read('<p>Date: 10–12 April 2027</p>')).toMatchObject({ eventStart: { value: '2027-04-10' }, eventEnd: '2027-04-12' });
    expect(read('<p>When: April 10 - 12, 2027</p>')).toMatchObject({ eventStart: { value: '2027-04-10' }, eventEnd: '2027-04-12' });
    expect(read('<p>Event dates: 30 Dec to 2 Jan 2027</p>').eventStart?.value).toBe('2026-12-30');
    expect(read('<div>Date and time</div><div>Sat, 10 April 2027, 9:30 AM IST</div>').eventStart?.value).toBe('2027-04-10T09:30+05:30');
    expect(read('<p>Posted 3 April 2027</p>').eventStart).toBeUndefined();
  });
  it('reads a submission date, also after the event has started', () => {
    expect(read('<p>Submit your project by 12 April 2027, 5 PM</p>', '2027-04-10').submissionDeadline?.value).toBe('2027-04-12T17:00');
    expect(read('<p>Submission deadline: 12 April 2027</p>').submissionDeadline?.value).toBe('2027-04-12');
  });
  it('reads the cost when there is one answer', () => {
    expect(read('<p>Fee ₹500.</p>').fee).toEqual({ type: 'paid', amount: '500', currency: 'INR' });
    expect(read('<p>Registration fee: Rs. 1,250.00</p>').fee).toEqual({ type: 'paid', amount: '1250', currency: 'INR' });
    expect(read('<dt>Entry fee</dt><dd>$20</dd>').fee).toEqual({ type: 'paid', amount: '20', currency: 'USD' });
    expect(read('<p>Free entry for all</p>').fee).toEqual({ type: 'free' });
    expect(read('<p>Registration Fee: ₹400 per team (first round), ₹2,000 per team (final)</p>').fee).toEqual({ type: 'paid' });
    expect(read('<p>Free entry</p><p>Workshop fee: ₹300</p>').fee).toBeUndefined();
    expect(read('<p>Prizes worth ₹50,000</p>').fee).toBeUndefined();
    expect(read('<p>Feel free to register</p>').fee).toBeUndefined();
  });
});
