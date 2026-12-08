# Eventry MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A single-user web app where events are entered by hand and reminder emails arrive before their deadlines.

**Architecture:** Next.js App Router app. All date, filtering and reminder rules are pure functions in `src/lib/domain`. Supabase stores data and signs in; a Supabase timer calls a protected route that sends due reminders through Resend.

**Tech Stack:** Node 24, Next.js 16, TypeScript, Tailwind CSS 4, `@supabase/supabase-js` 2 with `@supabase/ssr`, Resend 6, Luxon 3, Zod, `lucide-react`, Vitest 5, Testing Library, `@electric-sql/pglite` (database tests without Docker).

**Spec:** `docs/superpowers/specs/2026-12-08-eventry-mvp-design.md`. Visual rules: `DESIGN-SYSTEM.md`. Reference rendering: `design-preview.html`.

## Global Constraints

- No scraping or AI. The server never fetches a user-supplied link.
- Sign-in only for the address in `ALLOWED_EMAIL`.
- Only Title is required. Event links and cover URLs must start with `http://` or `https://`.
- A deadline without a time means 11:59 PM in the event's timezone.
- Reminders: registration 3 and 1 days before; submission 2 days; event start 1 day; 9:00 AM user's timezone; 6 hour minimum gap per event.
- Components use design tokens only. Fraunces for `display` and `h1`, Inter elsewhere. Covers 3:1. Large deadline chip on cards and detail.
- WCAG 2.2 AA, full keyboard use, 44 px touch targets, color never the only signal.
- Next 16 uses `src/proxy.ts` (not `middleware.ts`). Check library APIs against the installed version's docs.
- Secrets only in `.env.local` and host settings. Never commit them or ask for them in chat.
- Environment names: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `RESEND_API_KEY`, `EMAIL_FROM` (`Eventry <onboarding@resend.dev>`), `ALLOWED_EMAIL`, `APP_URL`, `CRON_SECRET`, `ACTION_SIGNING_SECRET`.
- Commit after each task with the session's attribution lines.

## Review Focus

1. Event end before start, or registration opening after it closes: the form rejects it with a message (Task 3).
2. Changing the timezone in Settings reschedules unsent reminders and never resends sent ones (Task 4).
3. Titles containing `<`, `&` or quotes appear as text in emails and the calendar feed, never as markup (Tasks 11, 13).
4. A double click or double Enter on Save creates one event (Task 8).
5. A broken cover image falls back to the gradient, and a very long unbroken title does not widen the card (Task 7).

## File structure

```
src/
  app/
    layout.tsx, globals.css, tokens.css
    login/                 page.tsx, actions.ts
    (app)/layout.tsx       navigation, banner, add button
    (app)/page.tsx         Library
    (app)/settings/        page.tsx, actions.ts
    (app)/events/actions.ts
    a/[token]/             page.tsx, actions.ts      email action page
    api/cron/dispatch/route.ts
    api/feed/[token]/route.ts
  proxy.ts
  components/ui/           Button, Field, Chip, Modal, SidePanel, Toast, Tabs
  components/events/       DeadlineChip, StatusMenu, OfficialPageButton, EventCard,
                           EventForm, EventDetail, Library, SystemBanner
  lib/domain/              types, dates, urgency, schema, url, query, reminders
  lib/server/              env, supabase, dispatch, email, tokens, ics, store
supabase/migrations/0001_init.sql, supabase/timer.sql
tests/                     mirrors src
```

---

### Task 1: Project scaffold and design tokens

**Files:** Create `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `.gitignore`, `.env.example`, `src/app/{layout.tsx,page.tsx,globals.css,tokens.css}`. Test: `tests/tokens.test.ts`.

**Interfaces:** Produces `npm run dev | build | test`; `@/` alias to `src/`; every CSS variable in `DESIGN-SYSTEM.md` section 8; dark theme via `data-theme="dark"` on `<html>`, following the system preference.

The folder has spaces and existing files, so write the config by hand (do not use `create-next-app`). Package name `eventry`.

- [ ] `git init -b main`; `.gitignore` covers `node_modules`, `.next`, `.env*` except `.env.example`.
- [ ] Install the stack; load Fraunces and Inter with `next/font`.
- [ ] Write the failing test:
```ts
it('tokens.css matches the design system', () => {
  const block = read('DESIGN-SYSTEM.md').split('```css')[1].split('```')[0];
  expect(normalize(read('src/app/tokens.css'))).toBe(normalize(block));
});
```
- [ ] Run `npm test`: FAIL (no tokens.css). Create it from that block, map tokens into Tailwind `@theme` in `globals.css`. Override `--font-display` / `--font-sans` with the `next/font` variables in `globals.css`, not in `tokens.css`.
- [ ] Run `npm test` and `npm run build`: both pass. Commit `chore: scaffold app and design tokens`.

### Task 2: Dates, tabs and urgency

**Files:** Create `src/lib/domain/{types.ts,dates.ts,urgency.ts}`. Test: `tests/domain/dates.test.ts`, `tests/domain/urgency.test.ts`.

**Interfaces (produces):**
```ts
type LocalDateTime = string; // 'YYYY-MM-DD' or 'YYYY-MM-DDTHH:mm'
type EventType = 'hackathon'|'designathon'|'conference'|'expo'|'workshop'|'competition'|'meetup';
type Status = 'saved'|'interested'|'registered'|'skipped'|'attended';
type ReminderKind = 'registration'|'submission'|'event_start';
interface EventRecord {
  id: string; title: string; sourceUrl: string|null; canonicalUrl: string|null; type: EventType|null;
  organizer: string|null; description: string|null; imageUrl: string|null;
  mode: 'online'|'offline'|'hybrid'|null; location: string|null; country: string|null;
  feeType: 'free'|'paid'|null; feeAmount: number|null; currency: string|null; timezone: string;
  registrationOpen: LocalDateTime|null; registrationClose: LocalDateTime|null;
  submissionDeadline: LocalDateTime|null; resultDate: LocalDateTime|null;
  eventStart: LocalDateTime|null; eventEnd: LocalDateTime|null;
  status: Status; tags: string[]; notes: string|null; disabledReminders: ReminderKind[]; createdAt: string;
}
toInstant(v: LocalDateTime, tz: string, dateOnly: 'start'|'end'): Date
tabOf(e: EventRecord, now: Date): 'upcoming'|'ongoing'|'past'
type Tone = 'neutral'|'info'|'warning'|'danger'|'closed'|'none';
urgencyOf(close: LocalDateTime|null, eventTz: string, userTz: string, now: Date): { tone: Tone; label: string; srLabel: string }
isClosingSoon(e: EventRecord, now: Date): boolean // open, closes within 7 days, status saved|interested
```

- [ ] Failing tests (`IST = 'Asia/Kolkata'`, `now = 2027-03-12T10:00+05:30`):
  - `toInstant('2027-03-14', IST, 'end')` is `2027-03-14T18:29:00.000Z`.
  - `tabOf`: no dates → upcoming; start only `2027-03-12` → ongoing; end `2027-03-11` → past; start `2027-03-20` → upcoming; status never changes the result.
  - `urgencyOf` close `2027-03-28` → neutral "Closes Mar 28"; `2027-03-21` → info "9 days left"; `2027-03-14` → warning "2 days left"; `2027-03-12T18:00` → danger "Closes today, 6 PM"; `2027-03-13T09:00` → danger "Closes tomorrow, 9 AM"; `2027-03-11` → closed "Closed"; null → none "Add deadline".
  - `srLabel` for the warning case is "Registration closes in 2 days".
- [ ] Run: FAIL. Implement with Luxon. Day counts are calendar days in `userTz`; "danger" means under 24 hours.
- [ ] Run: PASS. Commit `feat: date, tab and urgency rules`.

### Task 3: Validation, links, search and sort

**Files:** Create `src/lib/domain/{schema.ts,url.ts,query.ts}`. Test: matching files under `tests/domain/`.

**Interfaces:** Consumes Task 2 types. Produces:
```ts
eventInputSchema // Zod; output type EventInput = Omit<EventRecord,'id'|'createdAt'|'canonicalUrl'|'disabledReminders'>
canonicalizeUrl(url: string): string // drops utm_*, hash, trailing slash; lowercases host
interface Query { tab: 'upcoming'|'ongoing'|'past'|'all'; search: string; type?: EventType; mode?: EventRecord['mode'];
  cost?: 'free'|'paid'; status?: Status; country?: string; tag?: string; from?: string; to?: string;
  sort: 'deadline'|'date'|'added'|'name' }
queryEvents(events: EventRecord[], q: Query, now: Date): EventRecord[]
tabCounts(events: EventRecord[], now: Date): Record<Query['tab'], number>
```

- [ ] Failing tests:
  - Empty title rejected; title alone accepted.
  - `javascript:alert(1)` and `ftp://x` rejected as links.
  - End before start rejected: "End date is before the start date." Open after close rejected: "Registration opens after it closes."
  - `canonicalizeUrl('https://Site.com/e/?utm_source=ig&id=2#top')` is `https://site.com/e?id=2`.
  - Search matches title, organizer, tags and notes, ignoring case; `from`/`to` filter on event start.
  - Sort `deadline`: open deadlines ascending, then the rest by event start, undated last.
- [ ] Run: FAIL. Implement. Run: PASS. Commit `feat: validation and library queries`.

### Task 4: Reminder planning

**Files:** Create `src/lib/domain/reminders.ts`. Test: `tests/domain/reminders.test.ts`.

**Interfaces:** Produces:
```ts
interface ReminderSettings { timezone: string; sendTime: string /* 'HH:mm' */;
  offsets: { registration: number[]; submission: number[]; event_start: number[] } }
const DEFAULT_SETTINGS // 'Asia/Kolkata', '09:00', {registration:[3,1], submission:[2], event_start:[1]}
type ReminderState = 'scheduled'|'sending'|'sent'|'cancelled'|'missed';
interface PlannedReminder { key: string; kind: ReminderKind; remindAt: Date; deadlineAt: Date }
interface ExistingReminder extends PlannedReminder { id: string; state: ReminderState }
planReminders(e: EventRecord, s: ReminderSettings, existing: ExistingReminder[], now: Date): PlannedReminder[]
diffReminders(planned: PlannedReminder[], existing: ExistingReminder[]): { insert: PlannedReminder[]; revive: string[]; cancel: string[] }
```
Keys: `${kind}:${offset}:${deadlineAt.toISOString()}`, catch-up `${kind}:now:${iso}`, snooze `${kind}:snooze:${iso}:${sourceReminderId}`.

Rules: statuses per spec 6.4 table; skip kinds in `disabledReminders`; a slot is the deadline's calendar date in the user's timezone minus the offset, at `sendTime`, and must be before the deadline. Catch-up (registration and submission only): if any slot has passed, the deadline has not, and nothing was sent for that `kind + deadlineAt`, plan one at `now` and keep only later slots at least 6 hours away. An existing catch-up or snooze row stays planned while its deadline and status still apply.

- [ ] Failing tests (user `IST` unless stated):
  - Close `2027-03-15`, now `2027-03-01` → registration at `2027-03-12T03:30Z` and `2027-03-14T03:30Z`.
  - Now `2027-03-13T04:00Z` → catch-up at now plus `2027-03-14T03:30Z`. Now `2027-03-14T00:00Z` → catch-up only.
  - Deadline already passed → empty.
  - Status `registered` → no registration, submission kept, event start added; `skipped` and `attended` → empty.
  - User `America/New_York`, close `2027-03-15` → `2027-03-12T14:00Z` and `2027-03-14T13:00Z` (daylight saving).
  - Timezone change: `diffReminders` cancels old unsent rows, inserts new ones, and never lists a `sent` row in `revive` or `cancel`.
  - Planning twice with the first result as existing rows inserts nothing.
- [ ] Run: FAIL. Implement. Run: PASS. Commit `feat: reminder planning`.

### Task 5: Database

**Files:** Create `supabase/migrations/0001_init.sql`, `supabase/timer.sql`. Test: `tests/db/schema.test.ts` (PGlite with a stub `auth` schema providing `auth.users`, `auth.uid()` and roles `anon`, `authenticated`, `service_role`).

**Interfaces:** Produces tables, snake_case of `EventRecord` and `ReminderSettings`:
- `events` (+ `user_id`, `deleted_at`, `updated_at`)
- `reminders` (`id, event_id, user_id, key, kind, remind_at, deadline_at, state, attempts, last_error, claimed_at, sent_at, acknowledged_at`; unique `(event_id, key)`; cascade delete)
- `settings` (`user_id` primary key, `timezone, send_time, offsets jsonb, feed_token, last_timer_run`)
- `claim_due_reminders(p_now timestamptz, p_limit int) returns setof reminders`, executable by `service_role` only. Claims due `scheduled` rows and `sending` rows claimed over 10 minutes ago, using `for update skip locked`; ignores soft-deleted events.

`timer.sql` enables `pg_cron` and `pg_net` and schedules `*/5 * * * *` to POST `APP_URL/api/cron/dispatch` with `Authorization: Bearer CRON_SECRET`, reading both values from Supabase Vault.

- [ ] Failing tests: user B cannot select, update or delete user A's rows in each table; `anon` sees nothing; two successive claims return a due reminder once; a stale `sending` row is reclaimed; `authenticated` cannot execute the claim function.
- [ ] Run: FAIL. Write the migration with row-level security on all three tables. Run: PASS. Commit `feat: database schema and policies`.

### Task 6: Sign-in

**Files:** Create `src/lib/server/{env.ts,supabase.ts}`, `src/proxy.ts`, `src/app/login/{page.tsx,actions.ts}`, `src/components/ui/{Button.tsx,Field.tsx}`. Test: `tests/server/auth.test.ts`.

**Interfaces:** Produces `userClient()`, `adminClient()` (secret key, server only), `requireUser(): Promise<{ id: string; email: string }>`, `isAllowed(email: string): boolean`, `sendCode(email)`, `verifyCode(email, code)`.

- [ ] Failing tests: `isAllowed` ignores case and spaces; `sendCode` for another address never calls Supabase and returns the same message as for the allowed one.
- [ ] Run: FAIL. Implement: `signInWithOtp` with `shouldCreateUser: false`; proxy redirects signed-out or non-allowed users to `/login` (exempt `/login`, `/a/*`, `/api/*`). Screen per UX book 7.1 and 6.1: six boxes, paste, auto-submit, 30 second resend, Change email, wrong and expired code messages.
- [ ] Run: PASS; `npm run build` passes. Commit `feat: email code sign-in`.
- [ ] **User setup checkpoint** (Task 14 README lists the clicks): Supabase project, run the migration, create the one user, turn off new sign-ups, custom SMTP through Resend, email template using `{{ .Token }}`, fill `.env.local`. Then sign in for real. Later code tasks do not depend on this; their browser checks do.

### Task 7: Event card

**Files:** Create `src/components/ui/Chip.tsx`, `src/components/events/{DeadlineChip,StatusMenu,OfficialPageButton,EventCard}.tsx`. Test: `tests/components/EventCard.test.tsx`.

**Interfaces:** Produces
```ts
<DeadlineChip event={EventRecord} userTz={string} now={Date} size="sm"|"lg" />
<StatusMenu value={Status} onChange={(s: Status) => void} />
<OfficialPageButton url={string|null} onAddLink={() => void} variant="primary"|"secondary" />
<EventCard event={EventRecord} userTz={string} now={Date} onOpen={(id)=>void} onEdit={(id)=>void} onStatus={(id,s)=>void} onDelete={(id)=>void} />
```

- [ ] Failing tests:
  - With a link: "Official page" has `href` = link, `target="_blank"`, `rel="noopener noreferrer"`; clicking it does not call `onOpen`.
  - Without a link: shows "Add link", which calls `onEdit`.
  - Image `error` event replaces the image with the type gradient.
  - Title element has the two-line clamp and `overflow-wrap: anywhere`.
  - Deadline chip exposes `srLabel` and an icon.
- [ ] Run: FAIL. Implement per `DESIGN-SYSTEM.md` 5 and 6.4; overflow menu: Edit, Copy link, Delete.
- [ ] Run: PASS. Commit `feat: event card`.

### Task 8: Add, edit, delete and status

**Files:** Create `src/lib/server/store.ts`, `src/app/(app)/events/actions.ts`, `src/components/ui/{Modal,Toast}.tsx`, `src/components/events/EventForm.tsx`. Test: `tests/server/events.test.ts`, `tests/components/EventForm.test.tsx`.

**Interfaces:** Produces
```ts
interface Store { // Supabase implementation plus an in-memory one in tests/fakes.ts
  listEvents, getEvent, insertEvent, updateEvent, softDelete, restore,
  listReminders(eventId), applyReminderDiff(eventId, diff), getSettings, saveSettings }
syncReminders(store: Store, eventId: string, now: Date): Promise<PlannedReminder[]>
createEvent(input, { requestId: string, allowDuplicate?: boolean }): Promise<{ ok: true; id; message } | { ok: false; duplicateId?; errors? }>
updateEvent(id, input), setStatus(id, status), deleteEvent(id), restoreEvent(id), setReminderEnabled(id, kind, on)
```
`requestId` is a UUID made when the form opens and used as the new event's id, so a repeated submit inserts once.

- [ ] Failing tests: create stores reminders and returns "Saved. Reminders set for Mar 12 and Mar 14."; no applicable reminders returns "Saved. No reminders will be sent."; same `requestId` twice → one event; duplicate canonical link returns `duplicateId` unless `allowDuplicate`; status `registered` cancels registration reminders; delete then restore keeps reminders consistent; form keeps typed values when the action fails; missing deadline shows "No deadline found. Add one to get reminders."
- [ ] Run: FAIL. Implement the form per spec 6.2 (bottom sheet under 640 px; timezone select defaults to the user's), toast with Undo for 10 seconds on delete, optimistic status with rollback.
- [ ] Run: PASS. Commit `feat: manage events`.

### Task 9: Library

**Files:** Create `src/app/(app)/{layout.tsx,page.tsx}`, `src/components/ui/Tabs.tsx`, `src/components/events/Library.tsx`; remove `src/app/page.tsx`. Test: `tests/components/Library.test.tsx`.

**Interfaces:** Consumes `queryEvents`, `tabCounts`, `isClosingSoon`, `EventCard`, `EventForm`. Tab, search, filters and sort live in the URL query.

- [ ] Failing tests: counts per tab; "Closing soon" lists only matching events, nearest first, and is hidden when empty; `N` opens the form and `/` focuses search, neither while typing in a field; empty library shows "Your library is empty. Paste a link to start." with a link field that opens the form prefilled; no matches shows "No events match these filters." and Clear filters.
- [ ] Run: FAIL. Implement. Layout per `DESIGN-SYSTEM.md` 3.3 (1, 2, 3 columns; sidebar or bottom bar with floating add; filters in a bottom sheet on mobile). Add a loading skeleton.
- [ ] Run: PASS; check 375 px and 1280 px in both themes in a browser. Commit `feat: library`.

### Task 10: Event detail

**Files:** Create `src/components/ui/SidePanel.tsx`, `src/components/events/EventDetail.tsx`. Test: `tests/components/EventDetail.test.tsx`.

**Interfaces:** Consumes Task 7 and 8. Opens from `?event=<id>`.

- [ ] Failing tests: every non-empty field is shown; "Official page" is the primary action; timeline lists only present milestones in date order with passed ones marked; description collapses after 6 lines with "Read more"; reminder list shows time and state with a per-kind toggle; notes and tags save; Esc closes and focus returns to the card.
- [ ] Run: FAIL. Implement per spec 6.1 and UX book 7.4 (no source or re-fetch section). Run: PASS. Commit `feat: event detail`.

### Task 11: Sending reminders

**Files:** Create `src/lib/server/{dispatch.ts,email.ts,tokens.ts}`, `src/app/api/cron/dispatch/route.ts`, `src/components/events/SystemBanner.tsx`. Test: `tests/server/{dispatch,email,tokens}.test.ts`.

**Interfaces:** Produces
```ts
signToken(p: { reminderId: string; action: 'registered'|'snooze'; exp: number }): string // HMAC-SHA256, base64url
readToken(t: string, now: Date): { reminderId; action } | null
buildReminderEmail(e: EventRecord, r: ExistingReminder, s: ReminderSettings, now: Date): { subject: string; html: string; text: string }
interface DispatchStore extends Store { claimDue(now, limit), markSent(id, at), markRetry(id, error), defer(id, at), markState(id, state), lastSentAt(eventId), touchTimer(now) }
dispatchDue(store: DispatchStore, send: (m, idempotencyKey: string) => Promise<void>, now: Date): Promise<{ sent: number; failed: number }>
systemWarning(lastRun: Date|null, problems: { title: string }[], now: Date): string|null
```
Expiry: event end (or start); with neither, 30 days after sending. Idempotency key is the reminder id.

- [ ] Failing tests:
  - Subject "Registration closes in 2 days: <title>"; the HTML escapes `<`, `&` and quotes in the title; Register now is absent without a link.
  - Altered or expired token → null.
  - Due reminder sends once; failure keeps it scheduled with `last_error`; past its deadline it becomes `missed` and is not sent.
  - Second reminder for an event within 6 hours is deferred, or cancelled if that passes the deadline.
  - `systemWarning` returns text for a failed or missed reminder, or a last run over 30 minutes old; otherwise null.
  - Route returns 401 without the right bearer secret.
- [ ] Run: FAIL. Implement with the content in UX book section 13, no Unsubscribe, "Manage reminders" → `/settings`. The route also purges events soft-deleted over a day ago. Banner has Dismiss (sets `acknowledged_at`).
- [ ] Run: PASS. Commit `feat: reminder sending and warnings`.

### Task 12: Email action page

**Files:** Create `src/app/a/[token]/{page.tsx,actions.ts}`. Test: `tests/server/email-actions.test.ts`.

**Interfaces:** Consumes `readToken`, `Store`, `syncReminders`. Produces `applyAction(store, token, now): Promise<{ ok: boolean; message: string }>`.

- [ ] Failing tests: rendering the page changes nothing; confirming "registered" sets status, shows "Nice. We'll stop the deadline reminders."; confirming twice is harmless; snooze adds one reminder 24 hours later, and pressing it again adds no second one; snooze past the deadline schedules nothing and says so; bad token or deleted event shows "This link has expired."
- [ ] Run: FAIL. Implement (POST via a server action only). Run: PASS. Commit `feat: email actions`.

### Task 13: Calendar feed and settings

**Files:** Create `src/lib/server/ics.ts`, `src/app/api/feed/[token]/route.ts`, `src/app/(app)/settings/{page.tsx,actions.ts}`. Test: `tests/server/{ics,settings}.test.ts`.

**Interfaces:** Produces `buildFeed(events: EventRecord[], now: Date): string`, `updateSettings(input: ReminderSettings)` (then `syncReminders` for every event), `regenerateFeedToken()`. Feed token: 32 random bytes.

- [ ] Failing tests: skipped and deleted events excluded; commas, semicolons, backslashes and newlines escaped; CRLF with lines folded at 75 octets; stable UIDs; date-only events are all-day with exclusive end; unknown or old token → 404; saving a new timezone reschedules unsent reminders only; offsets must be whole numbers 0 to 60.
- [ ] Run: FAIL. Implement; Settings has timezone, send time, offsets, feed link with Copy and Regenerate, Sign out. First visit creates the settings row with the browser's timezone. Run: PASS. Commit `feat: calendar feed and settings`.

### Task 14: Deploy and prove a real reminder

**Files:** Create `README.md` (local run, every setup click for Supabase, Resend and Vercel, the Vault secrets, running `timer.sql`).

- [ ] `npm test` and `npm run build` pass; keyboard-only pass over add, filter, detail and status; contrast and focus rings in both themes.
- [ ] **Ask the user before deploying.** Deploy to Vercel; the user enters the secrets there and in Supabase Vault.
- [ ] Add an event closing in two days. Within 10 minutes the email arrives; "Mark as registered" works; the feed loads in a calendar app. Report each result.
- [ ] Note the date, and ask the user to check after a week without opening the app that the timer still ran (spec section 8).
- [ ] Commit `docs: setup guide`.
