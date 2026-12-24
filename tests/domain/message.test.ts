import { describe, expect, it } from 'vitest';
import { readMessage } from '@/lib/domain/message';

const now = new Date('2026-12-23T06:00:00Z');
const read = (text: string, options = {}) => readMessage(text, now, options);

describe('reading a message', () => {
  it('takes the day before when it says "before" a day', () => {
    const { info } = read('Clay Workshop\nDate: 30 January 2027\nRegister before 22 January');
    expect(info.registrationClose).toBe('2027-01-21');
    expect(info.sources!.registrationClose).toBe('From your message: “Register before 22 January”. We used the day before.');
    expect(read('Clay Workshop\nDeadline: before 22 January').info.registrationClose).toBe('2027-01-21');
  });

  it('reads a WhatsApp invite', () => {
    const { info, link } = read(`[23/12/26, 6:05 pm] Asha: *🚀 Civic Design Hackathon 2027*

Hey everyone! Build for your city in 36 hours.

📅 *16 - 17 January 2027*
📍 Alliance Hall, Chennai
💰 Registration fee: ₹300 per person
⏳ *Last date to register:* 10/01/2027, 11:59 PM

Join the group: https://chat.whatsapp.com/abc123
Register here 👉 https://events.example.com/civic?utm_source=wa.`);
    expect(link).toBe('https://events.example.com/civic?utm_source=wa');
    expect(info).toEqual({
      title: 'Civic Design Hackathon 2027', type: 'hackathon', eventStart: '2027-01-16', eventEnd: '2027-01-17',
      location: 'Alliance Hall, Chennai', feeType: 'paid', feeAmount: '300', currency: 'INR', registrationClose: '2027-01-10T23:59',
      sources: { eventStart: 'From your message: “16 - 17 January 2027”.', registrationClose: 'From your message: “Last date to register: 10/01/2027, 11:59 PM”.' },
    });
  });

  it('reads an email', () => {
    const { info, link } = read(`From: Events Team <events@example.com>
Subject: Fwd: Poster Making Workshop
Hi,
You are invited to our workshop.
When: Saturday, 9 January 2027
Time: 10:30 AM - 1 PM IST
Where: Online
Organised by: Studio North
RSVP by 7 January. Entry is free.`);
    expect(link).toBeUndefined();
    expect(info).toMatchObject({
      title: 'Poster Making Workshop', type: 'workshop', eventStart: '2027-01-09T10:30+05:30', mode: 'online',
      organizer: 'Studio North', registrationClose: '2027-01-07', feeType: 'free',
    });
    expect(info.location).toBeUndefined();
  });

  it('takes a bare deadline as the registration, unless it is about submitting', () => {
    expect(read('Type Jam\nDeadline: 12 January 2027').info.registrationClose).toBe('2027-01-12');
    expect(read('Type Jam\nSubmit two posters\nDeadline: 12 January 2027').info.registrationClose).toBeUndefined();
    expect(read('Type Jam\nSubmission deadline: 12 January 2027').info).toMatchObject({ submissionDeadline: '2027-01-12' });
  });

  it('reads 3/4 the way you write it, and leaves it alone otherwise', () => {
    expect(read('Type Jam\nRegister by 03/04/2027').info.registrationClose).toBe('2027-04-03');
    expect(read('Type Jam\nRegister by 03/04/27').info.registrationClose).toBe('2027-04-03');
    expect(read('Type Jam\nRegister by 03/04/2027', { dayFirst: false }).info.registrationClose).toBeUndefined();
  });

  it('picks the event page over chats, maps and calls, and finds links without https', () => {
    expect(read('see https://maps.app.goo.gl/x and https://us02web.zoom.us/j/1 then luma.com/jam!').link).toBe('https://luma.com/jam');
    expect(read('join https://chat.whatsapp.com/x').link).toBeUndefined();
  });

  it('does not make a name out of a greeting or a sentence', () => {
    for (const text of ['Hey everyone, are you coming?', 'Register by 12 January 2027', 'We are hosting something nice, come along.', 'Date: 12 January 2027'])
      expect(read(text).info.title, text).toBeUndefined();
  });

  it('finds nothing in small talk', () => {
    expect(read('ok let me check and tell you tomorrow, thanks.')).toEqual({ info: {}, link: undefined });
  });

  it('takes a name only when something says it is an event', () => {
    for (const text of ['hello there\nhow are you', 'lunch at my place\nbring snacks', 'did you like the workshop?\nhow are you'])
      expect(read(text).info, text).toEqual({});
    for (const text of ['Type Jam\nhttps://events.example.com/jam', 'Type Jam\nSee you on 03/04/2027', 'Type Jam\nVenue: City Hall', 'Type Jam\nA workshop for students.', 'Type Jam\nEntry fee: ₹300'])
      expect(read(text).info.title, text).toBe('Type Jam');
    expect(read('Poster Making Workshop').info.title).toBe('Poster Making Workshop');
  });

  it('stays quick on a very long message', () => {
    const at = performance.now();
    read('*_ 📅 - '.repeat(50_000));
    read('a.'.repeat(100_000));
    read(`[1/1/27, 6:05 pm] ${'x '.repeat(50_000)}`);
    expect(performance.now() - at).toBeLessThan(2000);
  });
});
