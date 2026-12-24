# Pinned "Calm" redesign: design

Date: 2026-12-21. Approved by the user from the wireframes in `docs/superpowers/wireframes/2026-12-21-calm-wireframes.html`, with these answers: **6 rows** under the focus, a **cover picture** on the focus, and **black + orange** (violet accent dropped).

## Intent

A person who saves events from Instagram, LinkedIn, WhatsApp and newsletters mostly misses **deadlines** (register by, submit by), not events. Pinned's screen must answer "what is my move, and how long do I have?" in two seconds, with no choices to make. Luma is a reference for calm, not a template: no date rail, no cards.

## Goals / non-goals / anti-goals

- Goals: glanceable, one focus per screen, no noise, smooth. Home asks nothing of the person.
- Non-goals: new back-end features, discovery, hosting, sharing with others.
- Anti-goals: anything that makes the home screen busier (tabs, filters, badges, stamps, cards, shadows, several images).

## Principles that decide the design

Hick's law (one focus, one button) · glanceability (largest text = next deadline) · Von Restorff (orange appears once per screen: the time left) · progressive disclosure (details one tap away) · recognition over recall ("in 8 days") · proximity and white space instead of boxes · closure ("I've registered" moves the focus on; "You're all caught up") · trust (a plain "We'll email you Fri 9 AM").

## Screens

1. **Home `/`**: wordmark left, round `+` right. The **focus** (cover picture, small label "Your next deadline", title, countdown in orange, the deadline in words, black button "Open registration ↗" and a quiet "I've registered"). Then **Coming up**: at most **6** plain rows (title left, the one date right). Footer line: "We'll email you <next reminder> · Settings". Nothing else. Empty states: no events → "Nothing pinned yet" with Add; no actionable deadline → "You're all caught up" plus the next event.
2. **All events `/events`**: month groups of plain rows; List ⇄ Calendar toggle at top right (`?view=calendar`); search box appears only when there are more than 15 events. Finished and not-going events fade and sit last ("Earlier").
3. **Event `/events/[id]`**: one column. Cover, title, two facts (the deadline that matters; the event date), one status choice (Interested / Registered / Not going), reminder line, collapsed "Notes" and "Reminders" sections, and a "⋯" menu (Edit, Add to calendar, Copy link, Delete with undo).
4. **Add / Edit**: a sheet. First screen is only "Paste a link"; after reading, show what was found, then Save. "Add by hand" is a quiet link. Edit opens the existing full form in the same sheet.
5. **Settings, Reminders list, sign-in, status and 404 screens**: same tokens, same calm; reached from the Home footer ("Settings") and Settings ("Reminders").
6. **Phone**: the same single column; the `+` floats bottom right; Home shows as many rows as fit, up to 6.

## Rules

- **Focus** = the earliest open date that needs the person: registration close for events not yet registered (saved/interested), submission due for registered events, or the start of a registered event within 3 days. Ties: earlier first.
- **Coming up** = every other upcoming, not-skipped event, ordered by its next date (`nextDate`), undated last, capped at 6.
- **Countdown words**: under 1 hour "N minutes left"; under 24 hours "N hours left"; else "N days left"; the day count follows the user's time zone like the existing `urgencyOf`.
- Orange is `--urgent` and is used only for the countdown on Home/Event, and the day marker "today" with a deadline in the calendar. Never for backgrounds of large areas.
- Black primary button (`--ink` on `--on-ink`); no violet accent.
- Fonts: Inter for everything; Plus Jakarta Sans 700 only for the "Pinned" wordmark (unchanged).

## What goes away

Ticket rows, stamps, header pill, side panel, slide-over details, the tab bar (All/Upcoming/Going/Past), type menu, filter sheet, sort control, list-selection state, the event list on `/`, Reminders in the top navigation, "Add event" text button. Filters are **dropped on purpose** (search stays); this loses type/mode/cost/country/tag/date-range filtering. Recoverable from `.superpowers/backup-2026-12-21-before-calm/`.

## What stays (behaviour)

Server actions and data (`src/lib/server/*`, `src/lib/domain/*`), practice mode, paste-a-link reading, email reminders and their per-event on/off and custom reminders, notes and tags (in Edit), time zones, add-to-calendar, undo after delete, the offline notice and the reminder-warning banner (restyled).

## Approaches considered

1. **Replace the presentation layer, keep domain and server (chosen).** New pages and components; old ones deleted at the end. Cheapest to verify, keeps all data behaviour.
2. Re-skin the current screens: already tried twice; rejected by the user.
3. New app from scratch: throws away tested server logic; no benefit.

## Rulings (provisional, mine)

- Muted text `#6B6B74` (not the wireframe's `#8B8B94`) and orange text `#C2410C` (not `#E8590C`), because the token test requires 4.5:1 contrast. `#E8590C` is allowed only for dots and fills.
- Settings is reached from the Home footer, since the wordmark is a home link everywhere.
- Event detail becomes a real page (shareable address, working back button) instead of a dialog.
- Filters are dropped; search remains.
