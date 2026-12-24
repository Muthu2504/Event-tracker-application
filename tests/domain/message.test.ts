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

  // The ten invitations of the audit of 24 December 2026.
  it.each([
    ['a date under "Join …!"', 'Join *Craft & Code Night*!\n15 Jan 2027, 6 PM to 9 PM\nVenue: Freedom Park, Bengaluru\nRegister before 10 Jan: https://example.com/craft', { title: 'Craft & Code Night', eventStart: '2027-01-15T18:00', registrationClose: '2027-01-09' }],
    ['a date under the name', 'Craft & Code Night\n15 Jan 2027, 6 PM to 9 PM\nVenue: Freedom Park, Bengaluru', { title: 'Craft & Code Night', eventStart: '2027-01-15T18:00' }],
    ['labels', 'UX Jam\nDate: 20 January 2027\nTime: 10 AM\nLast date to register: 18 January 2027', { title: 'UX Jam', eventStart: '2027-01-20T10:00', registrationClose: '2027-01-18' }],
    ['emoji', '🚀 Design Sprint Weekend 🚀\n📅 6-7 Feb 2027\n📍 T-Hub, Hyderabad\n⏰ Registrations close 30 Jan 2027', { title: 'Design Sprint Weekend', eventStart: '2027-02-06', eventEnd: '2027-02-07', registrationClose: '2027-01-30' }],
    ['one sentence', 'Hey everyone! We are hosting Figma Friends Chennai on Saturday, 9 Jan 2027 at 4 PM. RSVP: https://example.com/f', { title: 'Figma Friends Chennai', eventStart: '2027-01-09T16:00' }],
    ['a hackathon', '*BuildForGood Hackathon*\nRegister by 25 Jan 2027\nSubmission deadline: 10 Feb 2027, 11:59 PM\nPrize pool 5 lakhs', { title: 'BuildForGood Hackathon', registrationClose: '2027-01-25', submissionDeadline: '2027-02-10T23:59' }],
    ['numbers', 'Type Workshop\nDate: 22/01/2027\nTime: 2:00 PM - 5:00 PM\nPlace: Online (Zoom)', { title: 'Type Workshop', eventStart: '2027-01-22T14:00' }],
    ['no year', 'Motion Meetup is back!\n16th January, 5:30 PM onwards\nThe Hive, Pune', { title: 'Motion Meetup', eventStart: '2027-01-16T17:30' }],
    ['an email', 'Subject: Portfolio Review Day - applications open\nHi all,\nPortfolio Review Day takes place on 28 January 2027. Apply by 20 January 2027.', { title: 'Portfolio Review Day', eventStart: '2027-01-28', registrationClose: '2027-01-20' }],
    ['a weekday first', "You're invited to Icon Design Masterclass\nTue, 12 Jan 2027 | 7:00 PM IST\nFree entry, register: https://example.com/i", { title: 'Icon Design Masterclass', eventStart: '2027-01-12T19:00+05:30' }],
  ])('reads %s', (_, text, want) => {
    const { info, ask } = read(text);
    expect(info).toMatchObject(want);
    expect(ask).toBeUndefined();
    if (!('eventStart' in want)) expect(info.eventStart).toBeUndefined();
  });

  it('asks, and fills in nothing, when it cannot tell which date is the start', () => {
    const two = read('Type Jam\nMeet and greet 10 Jan 2027\nMain day 12 Jan 2027, 10 AM');
    expect(two.info.eventStart).toBeUndefined();
    expect(two.ask).toMatchObject({ value: '2027-01-12T10:00' });
    // The date stands under words about something else.
    expect(read('Type Jam\nRegistrations open\n5 Jan 2027')).toMatchObject({ ask: { value: '2027-01-05' } });
    // It would start before registration closes.
    expect(read('Type Jam\n5 Jan 2027\nRegister by 9 Jan 2027')).toMatchObject({ info: { registrationClose: '2027-01-09' }, ask: { value: '2027-01-05' } });
  });

  it('leaves dates alone that are about something else, or gone by', () => {
    for (const text of ['Type Jam\nResults on 20 February 2027', 'Type Jam\nOnly 25 may attend', 'Type Jam\nLast held 3 March 2026', 'Type Jam\nEarly bird till 3 January 2027']) {
      const { info, ask } = read(text);
      expect([info.eventStart, ask], text).toEqual([undefined, undefined]);
    }
  });

  it('never makes a name out of a date, a call or a group', () => {
    for (const text of ['15 Jan 2027, 6 PM to 9 PM\nVenue: Freedom Park', 'Saturday 16 January\n5:30 PM onwards', 'Join Zoom Meeting\n16 January 2027', 'Join the group\n16 January 2027'])
      expect(read(text).info.title, text).toBeUndefined();
  });

  it.each([
    ['IxDA Bengaluru presents *Design Leadership Evening*\nFri 22 Jan, 6:30pm', 'Design Leadership Evening', '2027-01-22T18:30'],
    ["Hi Asha, hope you're well. We'd love to have you at our Creative Coding Workshop on 30th Jan 2027 from 10am to 1pm at NID Campus.", 'Creative Coding Workshop', '2027-01-30T10:00'],
    ['CALL FOR ENTRIES\nIndia Poster Biennale 2027\nLast date for submission: 5 March 2027', 'India Poster Biennale 2027', undefined],
    ['Webinar: Accessible Forms in Practice\n📅 14 Jan 2027 🕖 7 PM IST', 'Accessible Forms in Practice', '2027-01-14T19:00+05:30'],
    ['Registration open for DesignUp 2027\nDates: 5-7 February 2027\nUse code EARLY before 31 Dec', 'DesignUp 2027', '2027-02-05'],
    ['Craft Night, 15 Jan 2027', 'Craft Night', '2027-01-15'],
    ['[24/12/26, 10:15 am] Ravi: Guys check this out 🔥\n[24/12/26, 10:16 am] Ravi: *Hack The Future 3.0*\n🗓 Feb 20 - 22, 2027', 'Hack The Future 3.0', '2027-02-20'],
    ['Dear Designer,\n\nWe are pleased to invite you to the Annual Design Conclave 2027, to be held on 18th February 2027 at the Taj.\n\nRegards,\nOrganising Team', 'Annual Design Conclave 2027', '2027-02-18'],
    ['Free Figma workshop this Saturday!\n9 Jan, 11am - 1pm\nOnline on Zoom', 'Figma workshop', '2027-01-09T11:00'],
    ['Sketchnoting 101 with Priya\nWednesday, January 20th, 2027 at 6:30 PM', 'Sketchnoting 101 with Priya', '2027-01-20T18:30'],
    ['We’re back! Pecha Kucha Night Vol 12\nThursday 21st Jan | 7pm onwards | Bangalore International Centre', 'Pecha Kucha Night Vol 12', '2027-01-21T19:00'],
    ['Applications are now open for the Adobe Design Residency.\nDeadline: 31 January 2027\nProgramme begins 1 March 2027', 'Adobe Design Residency', '2027-03-01'],
    ['Design Hackathon 2027 | Register before 11:59 PM, 15 January 2027 | Event: 23-24 January 2027 | Venue: IIT Madras', 'Design Hackathon 2027', '2027-01-23'],
    ['Save the date\n14.02.2027\nLove Letters: A Typography Exhibition\nGallery 7, Mumbai', 'Love Letters: A Typography Exhibition', '2027-02-14'],
    ['Global Service Jam\n2027-03-12 to 2027-03-14\nWorldwide', 'Global Service Jam', '2027-03-12'],
    ['Calling all illustrators! ✏️\nInktober Wrap Party\n📆 Sunday, 17th January 2027\n🕒 4 PM', 'Inktober Wrap Party', '2027-01-17T16:00'],
    ['TEDxManipal 2027 – Tickets out now!\n27.01.2027 | 10:00 AM | MIT Quadrangle', 'TEDxManipal 2027', '2027-01-27T10:00'],
    ['Subject: Invitation: Research Ops Roundtable, 21 January\nJoin us at 3:30 PM IST on 21 January 2027.', 'Research Ops Roundtable', '2027-01-21T15:30+05:30'],
    ['Hi! A gentle reminder that our Service Design Bootcamp starts on Monday, 18 January 2027 at 9.30 am.', 'Service Design Bootcamp', '2027-01-18T09:30'],
    ['India HCI 2027\nNotification: 1 March 2027\nConference: 10-12 June 2027', 'India HCI 2027', '2027-06-10'],
    ['Kerala Design Week is here 🌴\nFrom 12 Feb to 18 Feb 2027', 'Kerala Design Week', '2027-02-12'],
    ["You are invited to the opening of 'Lines & Forms'\nFriday 8 January 2027, 6 PM\nGallery Sumukha", 'Lines & Forms', '2027-01-08T18:00'],
    ['Virtual Workshop: Intro to Variable Fonts\n20 Jan 2027, 5 PM GMT', 'Intro to Variable Fonts', '2027-01-20T17:00+00:00'],
    ['Hackathon alert 🚨\nCode4Change 2027\nRegistration: 1 Jan - 15 Jan 2027\nEvent: 30-31 Jan 2027', 'Code4Change 2027', '2027-01-30'],
    ['Lunch tomorrow? I can do 2 Jan or 3 Jan', undefined, undefined],
  ])('names %s', (text, title, start) => {
    const { info } = read(text);
    expect([info.title, info.eventStart]).toEqual([title, start]);
  });

  it('keeps the date of an old invitation, so the form can say it is over', () => {
    expect(read('Myntra presents\ndesignMyx\nSat, 30 Nov 2024 | 10 AM to 2 PM\nMyntra Office, Bengaluru\nRegistrations are live!').info).toMatchObject({ title: 'designMyx', eventStart: '2024-11-30T10:00' });
    expect(read('Type Jam\n12 Jan 2027\nPhotos: 3 March 2026').info.eventStart).toBe('2027-01-12');
  });

  it('takes the end of a registration period', () => {
    expect(read('Code4Change 2027\nRegistration: 1 Jan - 15 Jan 2027\nEvent: 30-31 Jan 2027').info.registrationClose).toBe('2027-01-15');
  });

  it('asks when one line has several dates, or names a final', () => {
    expect(read('Portfolio review slots\n12 Jan, 13 Jan and 14 Jan').ask).toMatchObject({ value: '2027-01-12' });
    expect(read('Hello all, happy to share that registrations for DesignX Summit (6 Feb 2027) are open till 20 Jan 2027!')).toMatchObject({ info: { title: 'DesignX Summit' }, ask: { value: '2027-02-06' } });
    expect(read('INTER COLLEGE CONTEST\nFinals: 30 Jan 2027')).toMatchObject({ ask: { value: '2027-01-30' } });
  });
});
