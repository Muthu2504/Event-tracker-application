import { describe, expect, it } from 'vitest';
import { guessType, readPageInfo } from '@/lib/domain/page-info';

const page = (head: string) => `<html><head>${head}</head><body>x</body></html>`;
const ld = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
const URL_ = 'https://events.example.com/a/b';

describe('reading what a page says about itself', () => {
  it('uses the event data the page publishes', () => {
    const info = readPageInfo(
      page(ld({
        '@context': 'https://schema.org', '@type': 'Event', name: 'Type &amp; Motion Jam',
        startDate: '2027-04-10T09:00:00+05:30', endDate: '2027-04-11',
        description: 'Two days of lettering.', image: ['/cover.png'],
        organizer: { '@type': 'Organization', name: 'Studio North' },
        eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
        location: { '@type': 'Place', name: 'Hall', address: { addressLocality: 'Chennai', addressCountry: 'India' } },
      })),
      URL_,
    );
    expect(info).toEqual({
      title: 'Type & Motion Jam', description: 'Two days of lettering.', imageUrl: 'https://events.example.com/cover.png',
      organizer: 'Studio North', eventStart: '2027-04-10T09:00+05:30', eventEnd: '2027-04-11', location: 'Chennai', country: 'India',
      mode: 'offline',
    });
  });

  it('finds an event inside @graph and with a more specific kind', () => {
    const info = readPageInfo(page(ld({ '@graph': [{ '@type': 'WebSite', name: 'Site' }, { '@type': ['EducationEvent'], name: 'Poster Workshop', startDate: '2027-05-02' }] })), URL_);
    expect(info.title).toBe('Poster Workshop');
    expect(info.eventStart).toBe('2027-05-02');
    expect(info.type).toBe('workshop');
  });

  it('falls back to Open Graph, then the page title', () => {
    expect(readPageInfo(page('<meta property="og:title" content="Open Data Hackathon"><meta property="og:image" content="https://cdn.example.com/i.jpg"><title>Other</title>'), URL_))
      .toEqual({ title: 'Open Data Hackathon', imageUrl: 'https://cdn.example.com/i.jpg', type: 'hackathon' });
    expect(readPageInfo(page('<title> Plain   page </title>'), URL_)).toEqual({ title: 'Plain page' });
  });

  it('never takes one date for another, and keeps a clock time with its offset', () => {
    const info = readPageInfo('<title>Summit</title><body>Registration closes 12 March 2027</body>', URL_);
    expect(info.eventStart).toBeUndefined();
    expect(readPageInfo(page(ld({ '@type': 'Event', name: 'X', startDate: '2027-04-10T23:30:00-08:00' })), URL_).eventStart).toBe('2027-04-10T23:30-08:00');
    expect(readPageInfo(page(ld({ '@type': 'Event', name: 'X', startDate: '2027-04-10T00:00:00' })), URL_).eventStart).toBe('2027-04-10'); // midnight means no time
  });

  it('keeps a short summary without contact details, and no person’s name', () => {
    const info = readPageInfo(page(ld({ '@type': 'Event', name: 'X', organizer: { '@type': 'Person', name: 'Asha Rao' },
      description: `Write to asha@example.com or +91 98765 43210. ${'Lettering for everyone. '.repeat(40)}` })), URL_);
    expect(info.organizer).toBeUndefined();
    expect(info.description).not.toMatch(/example\.com|98765/);
    expect(info.description!.length).toBeLessThanOrEqual(300);
    expect(info.description).toMatch(/…$/);
  });

  it('reads cost and closing date from the tickets', () => {
    const tickets = (offers: unknown) => readPageInfo(page(ld({ '@type': 'Event', name: 'X', startDate: '2027-04-10', offers })), URL_);
    expect(tickets({ price: '500.00', priceCurrency: 'INR', validThrough: '2027-04-05T18:00:00+05:30' })).toMatchObject({
      feeType: 'paid', feeAmount: '500', currency: 'INR', registrationClose: '2027-04-05T18:00+05:30', sources: { registrationClose: 'From the page’s ticket details.' } });
    expect(tickets([{ price: 0 }]).feeType).toBe('free');
    const two = readPageInfo(page(ld({ '@type': 'Event', name: 'X', offers: { price: 400, priceCurrency: 'INR' } })) + '<p>Fee: ₹400 per team, ₹2,000 in the final</p>', URL_);
    expect(two.feeType).toBe('paid');
    expect(two.feeAmount).toBeUndefined();
    expect(tickets([{ price: 100, priceCurrency: 'INR' }, { price: 200, priceCurrency: 'INR' }])).toMatchObject({ feeType: 'paid' });
    expect(tickets([{ price: 100, priceCurrency: 'INR' }, { price: 200, priceCurrency: 'INR' }]).feeAmount).toBeUndefined();
    expect(tickets({ price: 5, validThrough: '2027-05-01' }).registrationClose).toBeUndefined(); // after the event
  });

  it('ignores impossible dates, broken data and unsafe image links', () => {
    const info = readPageInfo(
      page('<script type="application/ld+json">{ not json</script>' + ld({ '@type': 'Event', name: 'X', startDate: '2027-02-31', image: 'javascript:alert(1)' })),
      URL_,
    );
    expect(info).toEqual({ title: 'X' });
  });

  it('treats a virtual location as online, and online plus a place as hybrid', () => {
    const virtual = { '@type': 'VirtualLocation', url: 'https://zoom.example' };
    expect(readPageInfo(page(ld({ '@type': 'Event', name: 'X', location: virtual })), URL_).mode).toBe('online');
    expect(readPageInfo(page(ld({ '@type': 'Event', name: 'X', location: [virtual, { '@type': 'Place', name: 'Pune' }] })), URL_).mode).toBe('hybrid');
  });

  it('returns nothing for a page that says nothing', () => {
    expect(readPageInfo('<html></html>', URL_)).toEqual({});
  });
});

describe('suggesting a kind from the title', () => {
  it.each([
    ['City Designathon 2027', 'designathon'], ['Hackathon for Good', 'hackathon'], ['Letterpress workshop', 'workshop'],
    ['UX Summit', 'conference'], ['Design Expo', 'expo'], ['Chennai Design Meetup', 'meetup'], ['Poster contest', 'competition'],
  ])('%s is %s', (title, type) => expect(guessType(title)).toBe(type));
  it('says nothing when the title does not', () => expect(guessType('Something new')).toBeUndefined());
});
