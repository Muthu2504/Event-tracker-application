import { describe, expect, it } from 'vitest';
import { dateIn } from '@/lib/domain/page-text';
import { readPosterAnswer } from '@/lib/domain/poster';

const now = new Date('2026-12-23T06:00:00Z');
const text = `CIVIC DESIGN HACKATHON 2027
16 - 17 JAN 2027
10:30 AM IST
Alliance Hall, Chennai
Register by 10 January, 11:59 PM
Organised by Studio North
Entry fee ₹300
www.civic-jam.in/2027`;
const answer = {
  text, title: 'Civic Design Hackathon 2027', start: '16 - 17 JAN 2027', end: null, startTime: '10:30 AM IST',
  registrationCloses: 'Register by 10 January, 11:59 PM', submissionDue: null, place: 'Alliance Hall, Chennai',
  organiser: 'Studio North', fee: 'Entry fee ₹300', link: 'www.civic-jam.in/2027',
};
const read = (change: object = {}) => readPosterAnswer({ ...answer, ...change }, now)!;

describe('a poster read by AI', () => {
  it('works the dates out from the copied words', () => {
    expect(read()).toEqual({
      link: 'https://www.civic-jam.in/2027',
      info: {
        title: 'Civic Design Hackathon 2027', type: 'hackathon', eventStart: '2027-01-16T10:30+05:30', eventEnd: '2027-01-17',
        registrationClose: '2027-01-10T23:59', location: 'Alliance Hall, Chennai', organizer: 'Studio North',
        feeType: 'paid', feeAmount: '300', currency: 'INR',
        sources: {
          eventStart: 'From your poster: “16 - 17 JAN 2027, 10:30 AM IST”.',
          registrationClose: 'From your poster: “Register by 10 January, 11:59 PM”.',
        },
      },
    });
  });

  it.each([
    ["6th & 7th Feb '27", '2027-02-06', '2027-02-07'],
    ['6 and 7 February 2027', '2027-02-06', '2027-02-07'],
    ['6, 7 & 8 Feb 2027', '2027-02-06', '2027-02-08'],
    ['Feb 6 & 7, 2027', '2027-02-06', '2027-02-07'],
    ['Feb 6 and 20 seats', '2027-02-06', undefined],
    ["6 Feb '28", '2028-02-06', undefined],
  ])('starts on the first day of %s', (start, from, to) => {
    const { info } = read({ text: `${text}\n${start}`, start, startTime: null });
    expect([info.eventStart, info.eventEnd]).toEqual([from, to]);
  });

  it('heeds "before", even when the model leaves it out of the date', () => {
    const say = (line: string, registrationCloses: string) => read({ text: text.replace('Register by 10 January, 11:59 PM', line), registrationCloses }).info;
    for (const copied of ['before 10 January', '10 January']) {
      const info = say('Register before 10 January', copied);
      expect(info.registrationClose).toBe('2027-01-09');
      expect(info.sources!.registrationClose).toBe('From your poster: “before 10 January”. We used the day before.');
    }
    expect(say('Register on or before 10 January', '10 January').registrationClose).toBe('2027-01-10');
    expect(say('Register before 10 January, 6 PM', '10 January, 6 PM').registrationClose).toBe('2027-01-10T18:00');
  });

  it('drops anything that is not in the words it copied', () => {
    const { info, link } = read({ title: 'Startup Summit', start: '20 January 2027', registrationCloses: '5 January', place: 'Mumbai', organiser: 'Acme', fee: 'Free', link: 'evil.example/x' });
    expect(info).toEqual({});
    expect(link).toBeUndefined();
  });

  it('leaves unclear dates empty', () => {
    const vague = 'Next Friday\nRegister by 5 Jan or 8 Jan\nsoon';
    const { info } = read({ text: vague, start: 'Next Friday', registrationCloses: 'Register by 5 Jan or 8 Jan', submissionDue: 'soon' });
    expect([info.eventStart, info.registrationClose, info.submissionDeadline]).toEqual([undefined, undefined, undefined]);
  });

  it('takes a separate last date, over a new year too', () => {
    expect(read({ text: 'From 30 December to\n2 January', start: '30 December', end: '2 January', startTime: null }).info).toMatchObject({ eventStart: '2026-12-30', eventEnd: '2027-01-02' });
  });

  it('gives nothing for a picture of something else, or an answer in the wrong shape', () => {
    expect(readPosterAnswer({ text: 'Menu\nIdli ₹40' }, now)).toEqual({ info: {}, link: undefined });
    for (const bad of [null, 'x', [], {}, { text: 4 }]) expect(readPosterAnswer(bad, now)).toBeNull();
    expect(read({ title: 7, fee: ['x'] }).info.title).toBeUndefined();
  });

  it('finds one date wherever it stands', () => {
    expect(dateIn('Saturday, 9 January 2027')?.from).toEqual({ y: 2027, m: 1, d: 9 });
    expect(dateIn('Last date to register: 10/01/2027', true)?.from).toEqual({ y: 2027, m: 1, d: 10 });
    expect(dateIn('Batch 2027 of 300')).toBeNull();
  });
});
