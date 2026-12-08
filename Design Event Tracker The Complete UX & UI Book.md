# Design Event Tracker: The Complete UX & UI Book

*Working name: **Eventry** (placeholder). A personal event manager for hackathons, designathons, conferences, expos and competitions in design, dev and product.*

---

## 1. The Big Picture

### 1.1 The problem

Design and tech events are scattered across Google, Instagram, LinkedIn, Devfolio, Unstop, Eventbrite, Luma, college sites and more. Each has its own registration deadline, fee, location and rules. The cost of this scatter is simple: **missed deadlines and forgotten opportunities.**

### 1.2 The product in one sentence

> Paste any event link. The app reads the page, builds a clean event card, and makes sure you never miss the registration deadline.

### 1.3 Core promise

1. **Capture in one click** (extension, paste, or share).
2. **Understand at a glance** (title, dates, fee, mode, deadline).
3. **Get reminded at the right time** (email plus calendar).
4. **Look back later** (past events, filters, history).

### 1.4 Who it is for

- **Primary (you, now):** a designer or developer who hunts for events and wants one personal library.
- **Future:** students, design communities, freelancers, and teams who want shared event boards.

Design the MVP for a single user, but keep the structure ready for sharing later.

---

## 2. Users and Jobs To Be Done

| Job | When it happens | What the user wants |
| --- | --- | --- |
| Save an event I just found | While browsing Instagram, Google, LinkedIn | Save in under 5 seconds, no typing |
| Decide whether to join | Later, at a calm moment | See fee, dates, mode, deadline in one view |
| Not miss the deadline | Days before closing | A nudge by email and calendar |
| Track what I applied to | After registering | Mark as registered, see status |
| Look back | End of year or portfolio time | Past events filtered by year and type |

**Key insight:** capture happens in a rush (low attention), while review happens calmly (high attention). Design two different experiences: a **tiny, fast capture** and a **rich, calm library**.

---

## 3. UX Principles

1. **Capture must be effortless.** Every extra field in capture is a lost event.
2. **The deadline is the hero.** Registration close date is the most important data on every screen.
3. **Show urgency, not noise.** Color and ordering reflect time left, not decoration.
4. **Trust but let me fix.** Auto-extracted data can be wrong; editing must be one tap away.
5. **Never lose data.** If scraping fails, still save the link.
6. **Calm by default.** No forced notifications; reminders are sensible defaults that can be changed.
7. **Keyboard and mobile friendly.** Power users use shortcuts; phone users use thumbs.

---

## 4. MVP Scope

### 4.1 In scope

- Email login with OTP (no password)
- Add event by pasting a URL
- Chrome extension: "Save this page"
- Automatic extraction: title, description, image, dates, deadline, fee, mode, location, organizer
- Review and edit extracted data
- Library with tabs: **Upcoming, Ongoing, Past** (plus Saved)
- Filters, search and sorting
- Reminders by email (default 3 days and 1 day before the deadline, editable)
- Add to calendar (.ics download plus Google Calendar link; Outlook link)
- Status tracking: Saved, Interested, Registered, Skipped, Attended
- Notes and tags per event

### 4.2 Out of scope (later)

Shared boards, team workspaces, recommendations and discovery feed, mobile app, payment tracking, WhatsApp or push reminders, browser extensions beyond Chrome.

---

## 5. Information Architecture

### 5.1 Sitemap

- **Auth**
  - Login (email)
  - Verify OTP
- **App**
  - **Home** (Dashboard)
  - **Library** (all events; tabs: Upcoming, Ongoing, Past, Saved)
  - **Calendar** (month and agenda view)
  - **Event Detail** (full page or side panel)
  - **Add Event** (modal or sheet)
  - **Review Extracted Data** (step after add)
  - **Reminders** (upcoming reminders list and defaults)
  - **Settings** (profile, reminder defaults, calendar, extension, data export)
- **Chrome Extension**
  - Popup (save, quick edit, status)

### 5.2 Navigation model

- **Desktop:** left sidebar with Home, Library, Calendar, Reminders, Settings. A persistent **+ Add event** button at the top of the sidebar. Global search with shortcut **/** or **Cmd/Ctrl+K**.
- **Mobile:** bottom tab bar (Home, Library, Calendar, Reminders) with a floating **+** button. Settings lives under a profile avatar.

---

## 6. Core User Flows

### 6.1 Flow A: First-time login (OTP)

1. User lands on the login page and enters email.
2. Taps **Send code**. App shows a 6-digit input with a 30-second resend timer.
3. User enters the code; it auto-submits on the sixth digit.
4. First-time users see a 3-step welcome: (1) install extension, (2) connect calendar (optional), (3) add your first event.
5. All steps are skippable. The user lands on Home.

**Edge cases:** wrong code (shake plus message and attempts left), expired code (offer resend), email typo (back link keeps the typed email).

### 6.2 Flow B: Add an event by pasting a link

1. User presses **+ Add event** or the shortcut **N**.
2. A modal opens with a single field: *Paste an event link*. If the clipboard contains a URL, offer **Use copied link**.
3. User pastes. The app shows a loading state with the message *"Reading the page..."* and skeleton fields.
4. Extraction finishes (target under 8 seconds). The **Review screen** appears with prefilled fields.
5. Fields with low confidence are highlighted (see 8.3).
6. User taps **Save event**. A toast says *"Saved. Reminders set for Mar 12 and Mar 14."* with an **Undo** and **Edit reminders** action.

**Fast path:** a setting **"Save without reviewing"** saves immediately and shows a toast with **Review** link. Good for power users.

### 6.3 Flow C: Save from the Chrome extension

1. User is on an event page and clicks the extension icon (or presses the shortcut).
2. A compact popup shows the page title, image and a **Save** button already focused.
3. On click, the popup shows *"Saving..."* then a summary card: title, deadline, status chip, plus **Open in app** and **Edit**.
4. If the user is logged out, the popup shows a **Sign in** link that opens the app login and returns them.
5. If the event already exists, the popup says *"Already saved"* and shows its status and deadline.

### 6.4 Flow D: Receive a reminder and act

1. Email arrives: subject *"Registration closes in 2 days: \[Event name\]"*.
2. Email shows the event card, deadline, and three buttons: **Register now**, **Mark as registered**, **Snooze 1 day**.
3. Tapping **Mark as registered** opens a lightweight confirmation page (no login wall if the link is a signed token) and updates status.

### 6.5 Flow E: Mark progress

From any event card, the status chip is a dropdown: Saved, Interested, Registered, Skipped, Attended. Changing status to **Registered** stops registration-deadline reminders and, if available, starts event-date reminders.

### 6.6 Flow F: Review the past

User goes to Library, then **Past** tab, then filters by year and type. Each past event can be marked **Attended**, given notes and a rating, and exported.

---

## 7. Screen-by-Screen Specification

### 7.1 Login and OTP

- Centered card, product name, one-line promise: *"Never miss a design event again."*
- Single email field, primary button **Send code**.
- OTP screen: six boxes, paste support, auto-advance, visible timer, **Change email** link.
- No social login in MVP. No password.

### 7.2 Home (Dashboard)

Purpose: answer *"What needs my attention right now?"*

**Layout (desktop):**

1. **Header:** greeting and quick Add button.
2. **Closing soon strip:** horizontal cards for events whose registration closes within 7 days, sorted by time left. Each shows a countdown ("2 days left").
3. **Two columns below:**
   - Left: **This week** agenda (events starting or deadlines falling this week).
   - Right: **Recently added** and **Needs review** (events with extraction warnings).
4. **Quick stats row (optional):** Saved, Registered, Upcoming, Attended this year.

**Empty state:** illustration plus *"Paste your first event link"* with the input right on the page.

### 7.3 Library

Purpose: browse, filter, and manage everything.

- **Tabs:** Upcoming, Ongoing, Past, All. Count badge on each.
- **View toggle:** Cards (default), Compact list, Table.
- **Filter bar:** Type (Hackathon, Designathon, Conference, Expo, Workshop, Competition, Meetup), Mode (Online, Offline, Hybrid), Cost (Free, Paid), Status, Region or country, Date range, Tags.
- **Sort:** Deadline soonest (default for Upcoming), Event date, Recently added, Name.
- **Search:** matches title, organizer, tags, notes.
- **Bulk actions:** select multiple, then change status, add tag, delete.
- **Saved filters:** user can save a combination, e.g. "Free online hackathons".

**Event card anatomy (card view):**

- Cover image (Open Graph) with fallback gradient and event-type icon
- Title (two lines max)
- Organizer and location or mode
- Date range
- **Deadline chip** (hero element, see 8.4)
- Fee chip (Free or amount)
- Status dropdown
- Overflow menu: Edit, Add to calendar, Copy link, Delete

### 7.4 Event Detail

Opens as a right-side panel on desktop (keeps list context) and a full screen on mobile.

**Sections, top to bottom:**

1. **Hero:** image, title, organizer, type, mode.
2. **Key facts bar:** Event dates, Registration closes, Fee, Location, Team size (if found).
3. **Primary actions:** **Register** (opens original link), **Add to calendar**, status dropdown.
4. **About:** extracted description, collapsed after 6 lines with **Read more**.
5. **Timeline:** a vertical timeline of milestones: registration opens, registration closes, submission deadline, results, event start and end. Past milestones are checked off.
6. **Reminders:** list of scheduled reminders with toggles, plus **Add reminder**.
7. **Notes and tags:** free-text notes, tag input.
8. **Source:** original URL, last scraped time, **Re-fetch details** button, and a raw metadata view for debugging.

### 7.5 Add Event and Review

**Step 1: Paste link** (single field). **Step 2: Review** with two columns on desktop: left shows the editable form, right shows a live card preview.

**Fields:** Title, Type, Organizer, Description, Cover image, Event start and end, Registration open date, Registration close date, Submission deadline, Fee, Mode, Location, Registration URL, Tags.

**Rules:**

- Every field shows its **confidence** with a subtle dot (green: found clearly, amber: guessed, grey: missing).
- Missing deadline gets a prominent amber callout: *"We couldn't find a registration deadline. Add one so we can remind you."*
- Dates use a date picker plus typing; show timezone and let the user change it.
- **Save event** is always enabled (nothing is mandatory except the URL).

### 7.6 Calendar

- **Month view** with colored dots by type; deadlines shown with a flag icon, events as bars across dates.
- **Agenda view** (default on mobile): chronological list grouped by week.
- Click an item to open the detail panel.
- Toggle layers: Deadlines, Events, Reminders.
- **Export** button: subscribe to a personal **ICS feed URL** so everything shows in Google, Outlook or Apple Calendar automatically. This is the simplest free calendar integration and should be the MVP default.

### 7.7 Reminders

- List of upcoming reminders grouped by day: *Today, Tomorrow, This week, Later*.
- Each row: event name, reminder type (Deadline in 3 days), channel (Email), time, and actions (Snooze, Disable).
- **Defaults panel:** choose offsets (7 days, 3 days, 1 day, 2 hours), send time of day (e.g. 9:00 AM local), and channels (Email on by default).
- Per-event overrides live in Event Detail.

### 7.8 Settings

- **Profile:** email, timezone, language.
- **Reminders:** defaults as above, quiet hours.
- **Calendar:** ICS feed link, Google Calendar connect (later).
- **Extension:** install button, shortcut info, connection status.
- **Data:** export all as CSV or JSON, delete account.

### 7.9 Chrome Extension Popup

- Width 360 px. Three states: **Ready**, **Saving**, **Saved**.
- Ready: page favicon, title, **Save to Eventry** primary button, small **Choose status** dropdown (default Saved).
- Saved: success check, extracted deadline, **Open in app**, **Edit**, **Undo**.
- Right-click menu: *Save link to Eventry* (works on links in search results and Instagram).
- Error: *"Couldn't read this page. We saved the link, add details later."*

---

## 8. Key UX Systems

### 8.1 Event lifecycle

| Stage | Meaning | Where it appears |
| --- | --- | --- |
| Draft | Added, extraction in progress or unreviewed | Needs review |
| Upcoming | Event not started | Upcoming tab |
| Registration closing | Deadline within 7 days | Closing soon strip |
| Registration closed | Deadline passed, event not started | Upcoming (muted) |
| Ongoing | Between event start and end | Ongoing tab |
| Past | Event ended | Past tab |

The **tab** is derived from dates. The **status** (Saved, Registered, etc.) is the user's own choice. Keep these two ideas separate in the UI.

### 8.2 Extraction pipeline (UX view)

The extraction should try, in order: structured data (JSON-LD, Open Graph, meta tags), then page text analysis using an AI model, then fallback to title and image only.

User-facing behavior:

- Show progress: *Fetching page, Reading details, Finding dates.*
- Always save the URL first, so nothing is lost.
- If the page needs login (e.g. Instagram, LinkedIn), say so plainly: *"This page is private or needs login. Paste the event text instead, or fill the details manually."* Offer a **Paste text** option as the fallback.

### 8.3 Confidence and correction

- **High confidence:** shown normally.
- **Medium:** amber dot and a tooltip *"Check this date."*
- **Low or missing:** grey dot and empty field with placeholder.
- Show the **source snippet** next to important fields, e.g. *"Found on page: Registrations close 14 March."* Seeing evidence builds trust and speeds up correction.

### 8.4 Deadline urgency system

| Time left | Chip style | Label example |
| --- | --- | --- |
| More than 14 days | Neutral grey | Closes Mar 28 |
| 4 to 14 days | Blue | 9 days left |
| 1 to 3 days | Amber | 2 days left |
| Under 24 hours | Red | Closes today, 6 PM |
| Closed | Muted strikethrough | Closed |

Always pair color with text and an icon so it is readable without color.

### 8.5 Reminder logic

**Defaults when an event is saved:**

- Registration deadline minus 3 days, 9:00 AM local
- Registration deadline minus 1 day, 9:00 AM local
- Submission deadline minus 2 days (if present)
- Event start minus 1 day (only if status is Registered)

**Smart rules:**

- Skip any reminder already in the past.
- If the deadline is under 3 days away at save time, send one reminder immediately and one later (not a burst).
- Mark as **Registered** or **Skipped** cancels deadline reminders.
- Deduplicate: never send two emails for the same event within 6 hours.
- Optional **daily digest** at 8:00 AM that lists everything closing in 7 days.

### 8.6 Duplicate detection

Normalize URLs (strip tracking parameters such as utm\_\*). If a match exists, show *"You already saved this on Feb 2"* with **Open** and **Save anyway**. Also warn on near-duplicates by similar title and date.

---

## 9. Empty, Loading and Error States

| Situation | Message | Action |
| --- | --- | --- |
| No events yet | "Your library is empty. Paste a link to start." | Inline link field |
| No results for filter | "No events match these filters." | Clear filters |
| Extraction slow (over 10s) | "This page is taking a while." | Save link now, finish in background |
| Extraction failed | "We saved the link but couldn't read the page." | Edit manually, Paste text |
| Offline | "You're offline. Changes will sync." | None |
| Invalid link | "That doesn't look like a link." | Fix inline |
| Calendar connect failed | "Couldn't connect. Try the ICS link instead." | Copy ICS |

Use **skeleton loaders** for cards and detail pages, never blank screens. Prefer **optimistic updates** (status changes appear instantly, roll back on failure).

---

## 10. Visual Design System

### 10.1 Personality

Calm, focused, slightly editorial. It should feel like a well-made planner for designers, not a noisy event marketplace.

### 10.2 Layout

- 12-column grid on desktop, 4-column on mobile
- Base spacing unit: **4 px** (use 8, 12, 16, 24, 32, 48)
- Content max width: 1200 px; side panel: 480 px
- Border radius: 12 px for cards, 8 px for inputs, full for chips

### 10.3 Typography

- One sans-serif family (for example Inter or Geist) plus an optional display face for headings
- Scale: 12 / 14 / 16 / 20 / 24 / 32
- Body 14 to 16 px, line height 1.5; titles semibold

### 10.4 Color

- **Neutrals:** a 10-step grey scale for backgrounds, borders and text
- **Brand accent:** one confident color (e.g. indigo or violet) for primary actions
- **Semantic:** green (success, registered), blue (info), amber (warning, closing soon), red (urgent, error)
- **Event type colors** (subtle, used only for dots and tags): Hackathon, Conference, Expo, Workshop, Competition
- Support **light and dark** themes from day one via tokens

### 10.5 Core components

Button (primary, secondary, ghost, destructive), Input, Date picker, Select and multi-select, Chip, Status dropdown, Event card, Event row, Tabs, Modal, Side panel, Toast, Tooltip, Skeleton, Empty state, Timeline, Calendar grid, OTP input, Avatar menu.

### 10.6 Motion

150 to 250 ms ease-out for transitions. Panel slides in from the right. Toasts rise from the bottom. Respect **reduced motion** settings.

---

## 11. Responsive Behavior

| Breakpoint | Layout |
| --- | --- |
| Mobile (under 640 px) | Bottom tabs, single column cards, filters in a bottom sheet, detail as full screen |
| Tablet (640 to 1024 px) | Collapsible sidebar, two-column cards |
| Desktop (over 1024 px) | Fixed sidebar, three-column cards, side detail panel |

On mobile, the **share sheet** matters: aim to support the web **Share Target** so a user can share an Instagram or browser link straight into the app (as a PWA).

---

## 12. Accessibility

- Meet **WCAG 2.2 AA** contrast
- Full keyboard support; visible focus rings
- Semantic landmarks and heading order
- Screen-reader labels for chips, countdowns and icons ("Registration closes in 2 days")
- Never rely on color alone for urgency
- Touch targets at least 44 px
- Announce toasts and loading with ARIA live regions

---

## 13. Microcopy Guide

**Voice:** friendly, short, direct. Avoid hype.

| Moment | Copy |
| --- | --- |
| Login headline | "Never miss a design event again." |
| Add field placeholder | "Paste an event link" |
| Loading | "Reading the page..." |
| Saved toast | "Saved. We'll remind you 3 days before it closes." |
| Missing deadline | "No deadline found. Add one to get reminders." |
| Registered | "Nice. We'll stop the deadline reminders." |
| Delete confirm | "Delete this event? You can undo for 10 seconds." |
| Empty past | "Events you've attended will live here." |

### Reminder email template

**Subject:** Registration closes in 2 days: *Event name*

**Body:**

- Event image and title
- Closes **Fri, 14 Mar, 6:00 PM IST** (2 days left)
- Fee and mode in one line
- Buttons: **Register now**, **Mark as registered**, **Snooze 1 day**
- Footer: *Manage reminders* and *Unsubscribe*

Keep emails scannable in under 5 seconds.

---

## 14. Data Model (for design handoff)

**Event:** id, user\_id, source\_url, canonical\_url, title, description, image\_url, organizer, type, mode, location, country, fee\_type, fee\_amount, currency, timezone, event\_start, event\_end, registration\_open, registration\_close, submission\_deadline, result\_date, status, tags, notes, extraction\_confidence, raw\_metadata, created\_at, updated\_at.

**Reminder:** id, event\_id, kind, remind\_at, channel, state (scheduled, sent, snoozed, cancelled), created\_at.

**User:** id, email, timezone, reminder\_defaults, ics\_token, created\_at.

---

## 15. Suggested Tech Approach (brief)

- **Frontend:** React or Next.js, Tailwind with design tokens, a component library such as Radix or shadcn/ui
- **Backend:** Node or Python API, Postgres database, a job queue for extraction and reminders
- **Extraction:** fetch page, parse JSON-LD and Open Graph, then use an AI model to read page text into structured fields; use a headless browser for JavaScript-heavy pages
- **Auth:** email OTP via a provider such as Supabase Auth or Auth.js
- **Email:** Resend, Postmark or SES
- **Calendar:** generate an ICS feed per user (free and universal), add Google Calendar later
- **Extension:** Chrome Manifest V3, with a popup and a context-menu action calling your API

---

## 16. Success Metrics

- Time from paste to saved event (target under 15 seconds)
- Extraction accuracy for deadline (target above 85 percent correct)
- Events saved per week
- Percent of closing events that got a reminder before the deadline (target 100 percent)
- Registrations marked after a reminder

---

## 17. Roadmap

**Phase 1 (MVP, weeks 1 to 4):** OTP login, add by URL, extraction, library with tabs and filters, event detail, email reminders, ICS feed.

**Phase 2 (weeks 5 to 7):** Chrome extension, review screen polish, notes and tags, calendar view, daily digest.

**Phase 3 (weeks 8 to 10):** PWA share target, Google Calendar sync, saved filters, past-events insights and export.

**Phase 4 (product mode):** shared boards, discovery feed, community submissions, organizer profiles, mobile apps.

---

## 18. Build Checklist

- [ ] Define design tokens (color, type, spacing) and build the component library
- [ ] Design the five key screens first: Home, Library, Event Detail, Add and Review, Reminders
- [ ] Prototype the capture flow and test it with five real event links
- [ ] Collect 30 real event URLs to test extraction across sources
- [ ] Design all empty, loading and error states
- [ ] Write reminder emails and test on mobile mail clients
- [ ] Test deadline logic around time zones and daylight saving
- [ ] Run an accessibility pass before launch

---

## 19. Open Questions to Decide Early

1. Should the app be single-user only at first, or allow invites from day one?
2. Which sources matter most (Instagram, LinkedIn, Devfolio, Unstop, Luma)? Private ones need a paste-text fallback.
3. What is the default home view: Closing soon or Upcoming?
4. How much AI extraction cost per link is acceptable?
5. Do you want reminders only by email, or also browser notifications?

Answering these will sharpen the first design sprint.
