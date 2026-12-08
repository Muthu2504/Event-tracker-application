# Eventry MVP: design

Date: 2026-12-08. Status: approved by the user, including the missed-send banner and the official page button.

Related files in the project root: `Design Event Tracker The Complete UX & UI Book.md` (the full vision) and `DESIGN-SYSTEM.md` (visual source of truth), with `design-preview.html` as a rendered reference. **Where this document and the UX book differ, this document wins.**

## 1. Intent

Design and tech events are scattered, and registration deadlines get missed. The MVP is a working web app where one person records an event by hand, finds it again, and is emailed before its deadline.

**Success:** adding an event takes under a minute, and every saved event with a future deadline gets a reminder email before it closes.

## 2. Decisions made by the user

- Build a working app.
- Follow `DESIGN-SYSTEM.md` (Fraunces headings, indigo accent, 3:1 card covers, large deadline chip).
- **No scraping or automatic extraction.** The user types the event details in.
- Next.js on Vercel with Supabase, and Resend for email.

## 3. Goals, non-goals, anti-goals

**In scope**

- Email code (OTP) login, no password
- Add, edit and delete events by hand
- Library with Upcoming, Ongoing, Past and All tabs, a "Closing soon" strip, search, filters and sort
- Event detail with timeline, notes and tags
- Status: Saved, Interested, Registered, Skipped, Attended
- Email reminders with Register now, Mark as registered and Snooze 1 day
- Personal calendar feed (ICS URL)
- Settings: timezone, reminder defaults, calendar feed link, sign out
- Light and dark themes, mobile and desktop layouts

**Not in this version:** scraping, AI extraction, paste-text parsing, confidence dots, Chrome extension, Home dashboard, calendar screen, reminders screen, compact list and table views, bulk actions, saved filters, data export, account deletion, daily digest, quiet hours, image upload, PWA share target, sharing and teams.

**Anti-goals.** It has failed, even if it runs, if any of these happen: a reminder is silently missed; adding an event feels like paperwork; someone else can sign in or see the data.

## 4. Constraints

- One user. Sign-in is allowed only for one email address set in configuration.
- Free plans. No custom domain: email is sent from Resend's test sender, which delivers only to the Resend account's own address, so that address is the login email.
- Vercel's free plan is for non-commercial use.
- WCAG 2.2 AA, full keyboard use, 44 px touch targets.

## 5. Approaches

| Approach | Trade-off |
| --- | --- |
| **A. Next.js on Vercel, Supabase, Resend** (chosen) | Least to build. Free Supabase projects pause after a week of inactivity |
| B. One Node server with Postgres and a job queue on a paid host | More control, more to build and secure, likely a monthly fee |

For getting details in: automatic reading with Claude (about $0.15 per 100 links on Haiku) was offered. The user chose manual entry for the MVP.

## 6. How it works

### 6.1 Screens

| Screen | Contents |
| --- | --- |
| Login | Email, then six-digit code |
| Events (landing page) | Events grouped by how soon they are, tabs, search, type menu, filters and sort; details beside the list on wide screens |
| Calendar | A month of deadlines and event starts |
| Add and edit | One form in a modal (bottom sheet on mobile) |
| Event detail | Side panel on desktop, full screen on mobile |
| Settings | Timezone, reminder defaults, calendar feed link, sign out |
| Email action page | Confirms "Mark as registered" or "Snooze" |

Navigation: Events, Calendar and Settings, plus a persistent "Add event" button. `N` opens the add form and `/` focuses search.

**Official page button** (requested by the user): every event card, including those in "Closing soon", and the event detail have an "Official page" button that opens the event link in a new tab (`rel="noopener noreferrer"`), so the user can check deadlines and other details at the source. On a card it does not also open the detail panel. In the detail it is the primary action. Without a link, show "Add link", which opens the edit form (builder's call: the link stays optional).

The event detail shows every saved fact: all dates and deadlines, fee, mode, location, organizer, description, tags and notes.

**Design update, 2026-12-08** (approved by the user): urgency groups replace the "Closing soon" strip and tab counts; rows carry a quiet official-page icon in place of the button; in the details, "Mark registered" sits beside "Official page" and the other statuses are in the "more" menu. See `DESIGN-SYSTEM.md` section 6.

### 6.2 The add form

- **Always visible:** Title (required), Event link, Registration closes (date, optional time).
- **Under "More details":** Type, organizer, description, mode, location, country, fee (free or amount and currency), event start and end, registration opens, submission deadline, result date, timezone, cover image URL, tags, notes.
- Only Title is required. Without a registration deadline, show "No deadline found. Add one to get reminders."
- The event link must start with http or https. Links are never fetched by the server.
- If the same link (ignoring `utm_*` parameters) is already saved, say so and offer Open or Save anyway.
- After saving, a toast states when the reminders will be sent.
- Covers use the cover image URL if given, otherwise the type-color gradient.

### 6.3 Dates and tabs

- Dates are entered in the event's timezone, which defaults to the user's. A deadline without a time means 11:59 PM.
- **Past:** the event end (or the start day, if there is no end) is over.
- **Ongoing:** between start and end.
- **Upcoming:** everything else, including events with no dates. A closed registration shows muted.
- Tabs come from dates only. Status is the user's choice and never moves an event between tabs.
- Default sort: nearest open registration deadline first, then events without one by start date.

### 6.4 Reminders

| Reminder | When | Applies if status is |
| --- | --- | --- |
| Registration | 3 days and 1 day before close | Saved, Interested |
| Submission | 2 days before | Saved, Interested, Registered |
| Event start | 1 day before | Registered |

- Sent at 9:00 AM in the user's timezone. The day offsets and send time are editable in Settings. Event detail can turn each reminder on or off for that event.
- Reminders are recalculated when dates, status or defaults change. Already sent ones are never resent.
- Past reminder times are skipped, with one catch-up rule for registration and submission deadlines (builder-check call): if a reminder time that applies has already passed but the deadline has not (on save, date change or status change), and none was sent for that deadline, send one right away, plus the next scheduled one if it is at least 6 hours later. Event-start reminders have no catch-up. The toast says so if nothing will be sent.
- **Missed sends are shown in the app:** the Library shows a banner if a reminder failed to send or the timer has not run in the last 30 minutes.
- Never two emails for the same event within 6 hours; delay the second, unless that would be after the deadline, then drop it.
- A timer in Supabase runs every 5 minutes and asks the app to send whatever is due. A failed send is retried on later runs until the deadline passes. Each reminder is sent once even if two runs overlap.

### 6.5 Email and its buttons

Content and wording follow section 13 of the UX book (no "Unsubscribe" link in this single-user version; "Manage reminders" opens Settings).

- Register now: the event link (hidden if there is none).
- Mark as registered and Snooze 1 day: signed links that work without login and expire when the event ends, or after 30 days if it has no date.
- Opening a link changes nothing. The page shows a confirm button, so mail scanners cannot trigger it.
- Snooze sends the reminder again 24 hours later. If that is after the deadline, the page says so.

### 6.6 Calendar feed

A secret URL listing deadlines and events for all events except Skipped. The user can regenerate it, which disables the old one. Calendar apps refresh on their own schedule, so changes can take hours to appear.

### 6.7 Data and safety

- Tables: `events`, `reminders`, `settings`, based on section 14 of the UX book, without the extraction fields.
- Row-level security on every table.
- The send endpoint requires a secret. Secrets live in environment variables.
- Delete shows Undo for 10 seconds.
- Failed saves keep the form filled and say what went wrong.

## 7. Testing

- Automated tests for tab derivation, reminder scheduling (timezones and daylight saving included), link duplicate matching and email action tokens.
- A manual end-to-end check: add an event closing in two days and receive the real email.

## 8. Risks

- A paused Supabase project stops reminders. The 5-minute timer may or may not count as activity: check after a week without opening the app, and move to the paid plan or add an outside ping if it paused.

## 9. Setup the user must do

Create Vercel, Supabase and Resend accounts, and put the keys into the environment settings. Never paste keys into chat.

## 10. Left to the builder

Library choices within the stack, database schema details, component structure, form validation messages and file layout.

## 11. Later

Chrome extension, then automatic extraction from links, calendar screen, Home dashboard and daily digest.
