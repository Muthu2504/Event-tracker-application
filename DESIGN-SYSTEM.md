# Pinned Design System

Version 0.2: the neutral redesign approved on 2026-12-08. Builds on sections 8 to 13 of the UX book.

**Personality:** calm, neutral, quiet. Easy to scan, with colour kept for what needs attention.

**Rules that apply everywhere**

1. Use tokens only. No raw hex values or durations in components.
2. Colour appears only for urgency, selection and the main action. Everything else is neutral.
3. Colour never carries meaning alone: pair it with text.
4. Show the few things needed now; keep the rest one click away.
5. **Say it once.** A fact appears in one place on a screen. Do not restate a date next to itself, repeat a status the panel already shows, or pop up what is already visible.
6. **No browser-drawn controls** for choosing: use Choices, the date and time inputs, and the styled dropdown.
7. **Soft and calm.** Rounded shapes, tinted areas rather than ruled lines, rounded chevrons rather than solid triangles, and short gentle motion (off when the system asks for reduced motion).

---

## Logo

**Mark:** a ticket tilted -14 degrees with a white tick, no tile behind it, filled with a ticket-stub gradient `#FFB020` → `#F2683C` → `#D1344B` (top left to bottom right): events you are going to, and you have them covered. The gradient belongs to the logo only; do not use it for buttons or text. The browser tab uses the same drawing (`src/app/icon.svg`). Beside the name the ticket is 28 by 22px, about one and a half times the capital height, so neither outweighs the other.

**Name:** "Pinned" in Plus Jakarta Sans 700, 22px, tracking -0.025em, one colour (`text`). This font is for the name only. On phones the header shows the mark alone.

## 1. Typography

One family, **Inter** (fallback system-ui, sans-serif), for everything.

Use `font-variant-numeric: tabular-nums` for countdowns, dates and counts.

| Style | Size / line height | Weight | Use |
| --- | --- | --- | --- |
| `h1` | 22 / 30 | 600 | Page titles |
| `h2` | 19 / 26 | 600 | Detail title, month, dialog titles |
| `title` | 16 / 24 | 600 | Section headings |
| Item title | 15 / 20 | 500 | Rows in the list |
| `body` | 14 / 20 | 400 | Default text, buttons use 500 |
| Small | 13 / 18 | 400 | Row details, group labels at 12 and 500 |
| `caption` | 12 / 16 | 400 | Chips (500), helper text |

- Weights are 400, 500 and 600 only. 600 is for titles and dates.
- Sentence case everywhere. The only capitals are the month on a date tile.
- Reading width for long text: 65 characters at most.
- Inputs use 16 px on mobile so iOS does not zoom on focus.

---

## 2. Color

Components use **semantic tokens** (section 8). The raw scales below only feed those tokens.

### 2.1 Semantic tokens

The brand colour is **midnight navy**. Backgrounds, borders and text carry a little of it, so the whole app reads as one family and the warm logo stands out against it.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `bg` | `#F5F6FA` | `#0F111A` | Page background |
| `surface` | `#FFFFFF` | `#171A27` | Header, cards, panels, modals |
| `surface-sunken` | `#EFF1F7` | `#202435` | Date tiles, tab track, skeletons |
| `border` | `#E3E6F0` | `#2B3045` | Dividers, card edges |
| `field-border` | `#C3C8DA` | `#454B68` | Input and secondary button edges |
| `border-strong` | `#7C829C` | `#737A99` | Hovered field edge, checkbox edges |
| `hover` | `#ECEEF7` | `#262B3F` | Hover fill on rows, menus and quiet buttons |
| `text` | `#171C33` | `#ECEEF6` | Titles and body text |
| `text-muted` | `#555B76` | `#A9AFC8` | Details, helper text |
| `accent` | `#1F2A56` | `#AAB9F2` | Main button, links, selection, focus, secondary button text |
| `accent-hover` | `#2F3D75` | `#C4CEF7` | Main button on hover |
| `accent-pressed` | `#151D3F` | `#93A4E8` | Main button while pressed |
| `accent-subtle` | `#E7EAF7` | `#262F55` | Selected row, nav item, menu item; secondary button hover |
| `on-accent` | `#FFFFFF` | `#10152D` | Text on accent |

All text pairs meet 4.5:1 in both themes, in every state.

### 2.2 Which colour where

| Element | Rest | Hover | Pressed or selected |
| --- | --- | --- | --- |
| Primary button | `accent` fill, `on-accent` text | `accent-hover` | `accent-pressed` |
| Secondary button, menu button | `surface`, `field-border` edge, `accent` text | `accent-subtle`, `accent`-tinted edge | slightly deeper tint; open menus stay tinted |
| Ghost button, row, menu item | no fill, `text` | `hover` | `accent-subtle` with `accent` text |
| Link | `accent`, thin underline | thicker underline | |
| Tabs and joined choices | `text-muted` | `hover`, `text` | `surface` with `accent` text |
| Titles and body | `text` | | |
| Details and help | `text-muted` | | |

Links are always underlined: navy is close to the text colour, so colour alone would not mark them. Red means a deadline and green means registered; neither is used for anything else. The logo gradient stays on the logo.

### 2.3 Feedback colors

Each has text, background and border.

| Tone | Light (text / bg / border) | Dark (text / bg / border) | Meaning |
| --- | --- | --- | --- |
| `success` | `#166534` / `#ECFDF3` / `#BBF7D0` | `#86EFAC` / `#0F2A1A` / `#1F5133` | Registered, saved |
| `info` | `#2D3F8F` / `#EEF1FC` / `#CCD4F2` | `#B6C3F7` / `#1B2342` / `#36437C` | 4 to 14 days left |
| `warning` | `#92400E` / `#FFF8EB` / `#FDE68A` | `#FCD34D` / `#2E2208` / `#5C4310` | 1 to 3 days, check this field |
| `danger` | `#B91C1C` / `#FEF2F2` / `#FECACA` | `#FCA5A5` / `#331316` / `#6B242A` | Under 24 hours, errors, delete |

Event types are named in text and have no colours of their own.

---

## 3. Space, gaps and layout

### 3.1 Scale (4 px base)

| Token | px | Token | px |
| --- | --- | --- | --- |
| `space-1` | 4 | `space-6` | 24 |
| `space-2` | 8 | `space-8` | 32 |
| `space-3` | 12 | `space-12` | 48 |
| `space-4` | 16 | | |

### 3.2 Which gap goes where

| Place | Gap or padding |
| --- | --- |
| Icon to its label | 4 in chips, 8 in buttons |
| Chip to chip | 8 |
| Label to input | 8 |
| Input to helper or error text | 4 |
| Field to field | 16 |
| Lines inside a card (title, organizer, date) | 8 |
| Card padding | 16 |
| Card to card | 16 mobile, 24 desktop |
| Panel and modal padding | 16 mobile, 24 desktop |
| Heading to its content | 12 |
| Section to section | 32 |
| Page padding | 16 mobile, 24 tablet, 32 desktop |
| Page header to content | 24 |

**Rule:** space inside a group is always smaller than space between groups.

### 3.3 Layout

| Width | Navigation | Events | Details |
| --- | --- | --- | --- |
| Under 640 | Header (logo, search, add) and bottom bar | One column | Full screen |
| 640 to 900 | Header with text links | One column | Panel from the right |
| Over 900 | Header with text links | List beside details | Card, 380 px (400 over 1100) |

- Header 64 px. Content max width 1160 px.
- The details card stays in view while the list scrolls, and its top lines up with the first list card.

### 3.4 Sizes

| Control | Height | Horizontal padding |
| --- | --- | --- |
| Small (toolbars, desktop only) | 32 | 12 |
| Medium (default) | 40 | 16 |
| Large (login, extension save) | 48 | 24 |

Touch targets are at least 44 × 44 px on touch screens, even when the visible control is smaller.

---

## 4. Shape, depth, icons and motion

| Radius token | px | Use |
| --- | --- | --- |
| `radius-sm` | 12 | Buttons, fields, tabs, nav links, filter choices, rows, date tiles |
| `radius-md` | 16 | Menus, toasts, the deadline box |
| `radius-lg` | 16 | Cards, details, modals |
| `radius-full` | 999 | Status labels only ("Registered", "2 days left") |

Shapes inside a control (the selected tab, a menu item) use 9, so the two curves run parallel.

Items nested inside a menu or tab track use 6.

**Hover** is one thing everywhere: the `hover` fill. Borders do not change, except a field's, which darkens from `field-border` to `border-strong`. A field being typed in has an `accent` edge and an `accent-subtle` ring.

| Elevation | Light shadow | Use |
| --- | --- | --- |
| Flat | none, 1 px `border` | Cards at rest |
| `shadow-1` | `0 2px 8px rgb(24 24 31 / 0.08)` | Card hover |
| `shadow-2` | `0 8px 24px rgb(24 24 31 / 0.12)` | Menus, toasts |
| `shadow-3` | `0 16px 48px rgb(24 24 31 / 0.18)` | Modals, side panel |

In dark mode, keep the 1 px border on raised surfaces because shadows are hard to see.

**Focus ring:** 2 px `accent` outline with 2 px offset, on every interactive element.

**Icons:** Lucide, 1.5 px stroke. 16 px in chips and metadata, 20 px in buttons and navigation.

| Motion token | Value | Use |
| --- | --- | --- |
| `duration-fast` | 150 ms | Hover, chips, menus |
| `duration-base` | 200 ms | Modals, toasts |
| `duration-slow` | 250 ms | Side panel, bottom sheet |
| `ease-out` | `cubic-bezier(0.2, 0, 0, 1)` | All of the above |

With reduced motion turned on, remove movement and keep only fades.

---

## 5. Urgency and status

### 5.1 Deadline chip

| Time left | Tone | Icon (Lucide) | Label |
| --- | --- | --- | --- |
| Over 14 days | neutral | `calendar` | Closes Mar 28 |
| 4 to 14 days | info | `clock` | 9 days left |
| 24 hours to 3 days | warning | `hourglass` | 2 days left |
| Under 24 hours | danger | `alarm-clock` | Closes today, 6 PM (or tomorrow) |
| Passed | neutral, struck through | `circle-slash` | Closed |
| No deadline | dashed border | `calendar-plus` | Add deadline |

- Days are counted as calendar days in the user's timezone.
- A deadline with a date but no time closes at 11:59 PM in the event's timezone.
- Screen reader label is a full sentence: "Registration closes in 2 days".

### 5.2 Status chip

Status is the user's own choice and is separate from the date-based tab.

| Status | Tone | Icon |
| --- | --- | --- |
| Saved | neutral | `bookmark` |
| Interested | accent-subtle | `star` |
| Registered | success | `check` |
| Skipped | neutral, muted text | `x` |
| Attended | success with border | `award` |

### 5.3 Extraction confidence

| Level | Mark | Behavior |
| --- | --- | --- |
| High | green dot | Normal field |
| Medium | amber dot | Tooltip "Check this date" and source snippet |
| Missing | grey dot | Empty field with placeholder |

Each dot has a text alternative ("Found", "Guessed", "Missing").

---

## 6. Components

### 6.1 Button

| Variant | Style | Use |
| --- | --- | --- |
| Primary | `accent` fill, `on-accent` text | One per view: Save event, Register |
| Secondary | `surface` fill, `field-border` edge, `accent` text | Add to calendar, Cancel |
| Ghost | No fill, `text` | Toolbar and overflow actions |
| Destructive | `danger` text color as fill, `surface` text | Delete |

States: default, hover, pressed, focus, disabled (50% opacity), loading (spinner replaces the icon, width stays the same).

### 6.2 Inputs and choosing

**Optional choices** start with nothing selected, and a second tap lets go. No "Any" or "Not set" chip: only what you chose is highlighted. A choice that is always made (Sort by) is one joined bar.

**Filters** put short groups side by side (Mode and Cost, Country and Tag), keep labels above their choices, and show the date range as two fields, "From" and "To", under "Event starts". Clear all appears only when there is something to clear.

**Dialogs** share one padding: 16px on phones, 20px from 640px, where a dialog is 480px wide. The title bar and the action bar span the full width with a hairline, and nothing sits under the action bar.

**Tabs by time** carry a small count of what each would show with the current filters.

- `surface` fill, 1 px `field-border`, `radius-sm`, height 40 (44 on touch).
- Label above, helper or error below. Placeholders never replace labels.
- **Choices** (a few options): all in view as chips, "Not set" or "Any" first.
- **Dropdown** (long lists only, such as timezone): the app's menu style.
- **Date:** type it ("20 Mar 2027", "20/3/2027") or pick from the app's calendar. Arrows move by day and week, Page Up and Down by month, Esc closes.
- **Time:** typed ("6 PM", "18:30").
- Long forms are split into short named sections, with the actions always in view.

- **Sections in event details** (Timeline, Reminders, Notes): tabs in the same segmented control as the list, one panel at a time with a minimum height so the card does not jump. Save appears only once the notes change.
- **Disclosure** (only "More details" in the form): a text row with a chevron that turns.

### 6.3 Chip

Height 24, padding 8, `radius-full`, `caption` text, 16 px icon. A chip that opens a menu (status) shows a chevron and has a 44 px touch area.

**Large deadline chip** (event cards and event detail): height 32, padding 12, 14 / 20 text at weight 600. Only the deadline uses this size. Compact rows keep the standard chip.

### 6.4 Grouped list

```
This week                                  small muted label
┌────────────────────────────────────────┐
│ [DEC]  Event title        2 days left ↗ │
│ [ 8 ]  Hackathon · Chennai              │
└────────────────────────────────────────┘
```

- **Nothing found:** a soft icon, the search word itself ("No matches for “zzz”"), one line of advice and a button that clears exactly what is on. If the matches are only on another time tab, it says how many and offers "Show in All" instead of blaming the spelling. The details panel is put away, so there is nothing unrelated to act on; it also lets go of an event your search or filters have hidden. An event you have just changed stays open, so Undo is still there.
- Groups, in order: Happening now, This week (7 days), Next two weeks (up to 14 days), Later, No date yet, Past. Other sort orders show one ungrouped list.
- Date tile 48 px: the date that matters next (registration close while open, else submission or start).
- Right side: a coloured pill when closing within 3 days ("Today", "2 days left"), plain text up to 14 days, and nothing beyond that because the date tile says it. Registered, attended and skipped are the plain word there on every screen: soft green when going, grey for skipped. No badge, circle or icon, which would read as something selected.
- The state or countdown sits at the right edge. A row has one action, opening the details; the official page and "Add link" are the button there, not a second icon on the row.
- **Registered and attended** get one quiet signal in each place: the word in soft green in the list, the deadline box turned into the status in the details, a soft green mark on the calendar. No solid fills or tinted date tiles.
- The whole row selects the event. On phones the status moves under the title.

### 6.5 Event details

**Spacing:** 24px between blocks of the details; title with facts (16px) and the status box with its buttons (12px) sit closer. Order: title with a "more" menu (Edit, Copy link, Delete), facts, deadline box, **Mark registered** beside **Official page**, description, then Timeline, Reminders and Notes as tabs. **Facts** are one list right under the title: when (with weekdays), where, and the fee with its currency sign ("₹499 entry"). Each has a small icon instead of a visible label; the label stays for screen readers. No label-and-value table. The deadline box turns red or amber only while there is still something to do. Once registered, attended or skipped it states the status instead (soft green when going), so the status is said once. It is compact (10px by 14px padding, 2px between its two lines) and keeps the same height in every status. **Official page is always there:** with no link saved it is switched off, with "No link yet. Add link" under it. Interested, Skip and Attended live in the "more" menu. **One main button at a time:** Mark registered while that is the next step; once registered or attended, Official page. Undo is a small quiet link in the box, never a button of equal weight. The line under the status says what happens next ("No more registration reminders"), never something that reads as a fault. **Timeline:** passed steps have filled dots, the next step has a soft ring and says how far off it is ("Today", "Tomorrow", "In 12 days"), later steps are hollow. Once registered, registration dates are never the next step. Dates in the details are 13px. A passed step is its filled dot alone, with no tick. **Place:** a venue opens in Google Maps in a new tab; online events have no map link. **Pointer:** everything clickable shows the hand cursor. **Tooltips:** our own small dark label, for icon-only controls and shortened calendar titles, never the browser's `title`. Hover waits 400ms, keyboard focus shows it at once, touch never does. **Press:** buttons, tabs and chips shrink to 97% while pressed, unless reduced motion is on. A pressed list row turns a shade deeper than its hover. The month on a date tile is 11px.

### 6.6 Overlays and feedback

| Component | Spec | Keyboard and screen reader |
| --- | --- | --- |
| Tabs | Segmented control on a `surface-sunken` track | Arrow keys move between tabs |
| Modal | `radius-lg`, `shadow-3`, bottom sheet on mobile | Focus trapped, Esc closes, focus returns |
| Side panel | 480 px, slides from right, full screen on mobile | Same as modal |
| Toast | Bottom, `radius-md`, up to two actions, 10 seconds if it has Undo | `aria-live="polite"`, pauses on hover and focus |
| Tooltip | `caption`, 8 padding | Shows on focus as well as hover |
| Skeleton | `surface-sunken`, slow pulse | Container is `aria-busy` |
| Empty state | Icon, one sentence, one action, centered | Action is a real button or field |
| OTP input | Six 48 × 56 boxes, 8 gap, paste fills all | One labelled group, auto submits |
| Timeline | 8 px dots on a 1 px line, passed steps checked | An ordered list |
| Type menu | 220 px, count per type, check on the chosen one | Arrow keys move, Esc closes and returns focus |
| Filters | A chip per choice with "Any" first; Country and Tag only when used; sorting set apart; the main button says how many events will show | Each row is a labelled group of radios |
| Calendar | Monday first, days as soft tiles. Today: filled number and the word. Picked day or short range: soft accent, one day also ringed; a whole month or year is not tinted. Two marks a day, then "+N more" | Each day and mark is a named button |

**Calendar page.** A date range menu (today, yesterday, tomorrow, this and last week, month and year, custom) sits left; previous, Today and next sit right. Everything on the picked days is listed in full beside the grid (below it on narrower screens), with a coloured edge for deadline or start. Opening one shows its details with a secondary **Back to list** button above them, sharing its row with the "more" menu (desktop and tablet; phones use the close button and keep the menu by the title). An empty day offers the next dated event. On phones the cells show dots, and tapping a day lists it.

**Reminders page.** In the menu between Calendar and Settings. It lists the dates Pinned will email you about, soonest first, and is the place to take one away: the heading says so ("Pinned emails you before these dates. Remove one to stop its emails."), and **Email settings** sits at the right. One row per date (an event can have several): the date and weekday, the event name, what it is ("Registration closes · 3 days left"), two icons that appear only when you point at the row or tab into it (always shown on touch screens): × to remove and an arrow to open the event. Remove takes the row off at once and a toast offers **Undo**; to bring one back later, turn its reminders on in the event's Reminders tab. Rows are not clickable; pointing at one gives it a soft rounded highlight (the same shape on every row, with the lines between rows stepping aside) so it is clear which row the icons belong to. Six show, then **Show all N**. **Email settings** opens a side panel with one lead line, a group per date ("Before registration closes") of days (1 week to same day, five at most; chosen ones are solid navy with a tick, the rest white with an outline), the time of day from a menu, and Cancel / Save changes in a bar at the bottom edge.

**Your own reminder.** In an event's Reminders tab, **Add reminder** opens a small form (which date if there is more than one, a date and a time) with Add and Cancel. A wrong time is explained under the fields and nothing typed is lost. Only reminders that suit the event's status are offered.

**Status screens.** Page not found, something went wrong, and an expired email link share one card: a round accent-subtle icon, a heading, one plain sentence (at most 32 characters wide) and one primary button back to somewhere useful (Back to events, Try again, Open Pinned). Failures announce themselves as an alert; the others do not. They sit centred under the logo, in light and dark. **Offline** is not a screen but a slim fixed bar at the bottom (above the phone menu) reading "You're offline. Changes won't save until you're back."; it appears and goes with the connection and never moves the page.

---

## 7. Voice

Friendly, short, direct. No hype. Use the exact strings in section 13 of the UX book.

---

## 8. Code tokens

This block is the source of truth for the app. Tailwind and components read these variables.

```css
:root {
  --font-display: "Inter", system-ui, sans-serif;
  --font-sans: "Inter", system-ui, sans-serif;

  --bg: #F5F6FA;
  --surface: #FFFFFF;
  --surface-sunken: #EFF1F7;
  --border: #E3E6F0;
  --border-strong: #7C829C;
  --field-border: #C3C8DA;
  --hover: #F1F3FA;
  --text: #171C33;
  --text-muted: #555B76;
  --accent: #1F2A56;
  --accent-hover: #2F3D75;
  --accent-pressed: #151D3F;
  --accent-subtle: #E7EAF7;
  --on-accent: #FFFFFF;

  --success: #166534;  --success-bg: #ECFDF3;  --success-border: #BBF7D0;
  --info: #2D3F8F;     --info-bg: #EEF1FC;     --info-border: #CCD4F2;
  --warning: #92400E;  --warning-bg: #FFF8EB;  --warning-border: #FDE68A;
  --danger: #B91C1C;   --danger-bg: #FEF2F2;   --danger-border: #FECACA;


  --space-1: 4px;  --space-2: 8px;  --space-3: 12px; --space-4: 16px;
  --space-6: 24px; --space-8: 32px; --space-12: 48px;

  --radius-sm: 12px; --radius-md: 16px; --radius-lg: 16px; --radius-full: 999px;

  --shadow-1: 0 1px 2px rgb(23 28 51 / 0.05);
  --shadow-2: 0 8px 24px rgb(23 28 51 / 0.07);
  --shadow-3: 0 16px 48px rgb(23 28 51 / 0.18);

  --duration-fast: 150ms; --duration-base: 200ms; --duration-slow: 250ms;
  --ease-out: cubic-bezier(0.2, 0, 0, 1);
}

[data-theme="dark"] {
  --bg: #0F111A;
  --surface: #171A27;
  --surface-sunken: #202435;
  --border: #2B3045;
  --border-strong: #737A99;
  --field-border: #454B68;
  --hover: #1F2335;
  --text: #ECEEF6;
  --text-muted: #A9AFC8;
  --accent: #AAB9F2;
  --accent-hover: #C4CEF7;
  --accent-pressed: #93A4E8;
  --accent-subtle: #262F55;
  --on-accent: #10152D;

  --success: #86EFAC;  --success-bg: #0F2A1A;  --success-border: #1F5133;
  --info: #B6C3F7;     --info-bg: #1B2342;     --info-border: #36437C;
  --warning: #FCD34D;  --warning-bg: #2E2208;  --warning-border: #5C4310;
  --danger: #FCA5A5;   --danger-bg: #331316;   --danger-border: #6B242A;

}
```

### Add to calendar

Lives in an event's "More actions" menu, in its own labelled group (Google Calendar, Outlook, Download .ics). It adds one date only: the registration deadline while you still need to register, the event itself otherwise. It is left out when no date is ahead. Google and Outlook open in a new tab; the file is made in the browser, so nothing is sent to a server.
