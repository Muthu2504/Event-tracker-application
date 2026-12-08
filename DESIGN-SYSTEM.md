# Eventry Design System

Version 0.1 (draft for review). Builds on sections 8 to 13 of the UX book.

**Personality:** calm, focused, slightly editorial. A planner for designers, not an event marketplace.

**Rules that apply everywhere**

1. Use tokens only. No raw hex values, pixel sizes or durations in components.
2. The registration deadline is the loudest thing on a card.
3. Color never carries meaning alone: pair it with text and an icon.
4. Accent color is for actions and selection, not decoration.

---

## 1. Typography

| Role | Family | Fallback |
| --- | --- | --- |
| Display (page titles, event hero title) | Fraunces | Georgia, serif |
| Everything else | Inter | system-ui, sans-serif |

Use `font-variant-numeric: tabular-nums` for countdowns, dates, fees and table columns.

| Style | Size / line height | Weight | Family | Use |
| --- | --- | --- | --- | --- |
| `display` | 32 / 40 | 600 | Display | Greeting, event detail title |
| `h1` | 24 / 32 | 600 | Display | Page titles |
| `h2` | 20 / 28 | 600 | Inter | Section headings, modal titles |
| `title` | 16 / 24 | 600 | Inter | Card titles |
| `body-lg` | 16 / 24 | 400 | Inter | Descriptions, mobile inputs |
| `body` | 14 / 20 | 400 | Inter | Default UI text |
| `label` | 14 / 20 | 500 | Inter | Buttons, form labels, tabs |
| `caption` | 12 / 16 | 500 | Inter | Chips, metadata, helper text |

- Weights are 400, 500 and 600 only.
- Sentence case everywhere. No all-caps labels.
- Reading width for long text: 65 characters at most.
- Inputs use 16 px on mobile so iOS does not zoom on focus.

---

## 2. Color

Components use **semantic tokens** (section 8). The raw scales below only feed those tokens.

### 2.1 Neutrals

| Step | Hex | Step | Hex |
| --- | --- | --- | --- |
| 50 | `#F8F8FA` | 500 | `#6B6B7B` |
| 100 | `#F0F0F4` | 600 | `#545463` |
| 200 | `#E3E3E9` | 700 | `#3F3F4C` |
| 300 | `#CDCDD6` | 800 | `#2A2A34` |
| 400 | `#9E9EAC` | 900 | `#18181F` |

### 2.2 Semantic tokens

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `bg` | `#F8F8FA` | `#111116` | Page background |
| `surface` | `#FFFFFF` | `#18181F` | Cards, panels, modals |
| `surface-sunken` | `#F0F0F4` | `#22222B` | Neutral chips, hover rows, skeletons |
| `border` | `#E3E3E9` | `#2F2F3A` | Dividers, card edges |
| `border-strong` | `#85858F` | `#6E6E7E` | Input and checkbox edges |
| `text` | `#18181F` | `#F0F0F4` | Primary text |
| `text-muted` | `#545463` | `#B4B4C0` | Metadata, helper text |
| `accent` | `#4F46E5` | `#A5B4FC` | Primary buttons, links, selection, focus |
| `accent-hover` | `#4338CA` | `#C7D2FE` | Hover and pressed |
| `accent-subtle` | `#EEF2FF` | `#23234A` | Selected nav item, "Interested" chip |
| `on-accent` | `#FFFFFF` | `#18181F` | Text on accent |

### 2.3 Feedback colors

Each has text, background and border.

| Tone | Light (text / bg / border) | Dark (text / bg / border) | Meaning |
| --- | --- | --- | --- |
| `success` | `#166534` / `#ECFDF3` / `#BBF7D0` | `#86EFAC` / `#0F2A1A` / `#1F5133` | Registered, saved |
| `info` | `#075985` / `#EFF8FF` / `#BAE6FD` | `#7DD3FC` / `#0C2536` / `#164A66` | 4 to 14 days left |
| `warning` | `#92400E` / `#FFF8EB` / `#FDE68A` | `#FCD34D` / `#2E2208` / `#5C4310` | 1 to 3 days, check this field |
| `danger` | `#B91C1C` / `#FEF2F2` / `#FECACA` | `#FCA5A5` / `#331316` / `#6B242A` | Under 24 hours, errors, delete |

### 2.4 Event type colors

Used only for 8 px dots, cover fallbacks and calendar bars. Always shown with the type name or icon.

| Type | Light | Dark |
| --- | --- | --- |
| Hackathon | `#7C3AED` | `#C4B5FD` |
| Designathon | `#DB2777` | `#F9A8D4` |
| Conference | `#2563EB` | `#93C5FD` |
| Expo | `#0F766E` | `#5EEAD4` |
| Workshop | `#A16207` | `#FDE047` |
| Competition | `#C2410C` | `#FDBA74` |
| Meetup | `#4D7C0F` | `#BEF264` |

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

| Breakpoint | Grid | Navigation | Event cards |
| --- | --- | --- | --- |
| Mobile, under 640 | 4 columns, 16 gutter | Bottom tabs and floating add button | 1 column |
| Tablet, 640 to 1024 | 8 columns, 24 gutter | Collapsible sidebar | 2 columns |
| Desktop, over 1024 | 12 columns, 24 gutter | Fixed sidebar | 3 columns |

- Sidebar 240 px (64 px collapsed). Content max width 1200 px.
- Detail side panel 480 px. Modal 480 px, review modal 880 px.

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
| `radius-sm` | 8 | Buttons, inputs, menu items |
| `radius-md` | 12 | Cards, toasts, menus |
| `radius-lg` | 16 | Modals, bottom sheets |
| `radius-full` | 999 | Chips, avatar, floating button |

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
| Secondary | `surface` fill, `border-strong` edge | Add to calendar, Cancel |
| Ghost | No fill, `text` | Toolbar and overflow actions |
| Destructive | `danger` text color as fill, `surface` text | Delete |

States: default, hover, pressed, focus, disabled (50% opacity), loading (spinner replaces the icon, width stays the same).

### 6.2 Input, select, date picker

- `surface` fill, 1 px `border-strong`, `radius-sm`, height 40 (48 on mobile).
- Label above, helper or error below. Placeholders never replace labels.
- Error: `danger` border, icon and message.
- Date picker accepts typing and shows the timezone.

### 6.3 Chip

Height 24, padding 8, `radius-full`, `caption` text, 16 px icon. A chip that opens a menu (status) shows a chevron and has a 44 px touch area.

**Large deadline chip** (event cards and event detail): height 32, padding 12, 14 / 20 text at weight 600. Only the deadline uses this size. Compact rows keep the standard chip.

### 6.4 Event card

```
┌──────────────────────────────┐
│ cover image 3:1              │
├──────────────────────────────┤
│ ● Hackathon                ⋯ │  caption
│ Event title, up to two lines │  title
│ Organizer · Online           │  body, muted
│ Mar 20 – 22                  │  body, muted
│                              │
│ [ ⌛ 2 days left ]            │  large deadline chip, own line
│ [Free] [✓ Registered ▾]      │  caption chips
│ [ Official page ↗ ]          │  small secondary button, 44 px touch area
└──────────────────────────────┘
```

- `surface`, 1 px `border`, `radius-md`, 16 padding, 8 between lines.
- No image: soft gradient in the type color with the type icon.
- Hover: `shadow-1`. The whole card opens the detail panel. Menu and status chip work on their own.
- Loading: skeleton with the same shape.

### 6.5 Event row (compact list and table)

Height 56. Order: type dot, title and organizer, event date, deadline chip, fee, status, menu.

### 6.6 Overlays and feedback

| Component | Spec | Keyboard and screen reader |
| --- | --- | --- |
| Tabs | `label` text, 2 px accent underline, count badge | Arrow keys move between tabs |
| Modal | `radius-lg`, `shadow-3`, bottom sheet on mobile | Focus trapped, Esc closes, focus returns |
| Side panel | 480 px, slides from right, full screen on mobile | Same as modal |
| Toast | Bottom, `radius-md`, up to two actions, 10 seconds if it has Undo | `aria-live="polite"`, pauses on hover and focus |
| Tooltip | `caption`, 8 padding | Shows on focus as well as hover |
| Skeleton | `surface-sunken`, slow pulse | Container is `aria-busy` |
| Empty state | Icon, one sentence, one action, centered | Action is a real button or field |
| OTP input | Six 48 × 56 boxes, 8 gap, paste fills all | One labelled group, auto submits |
| Timeline | 8 px dots on a 1 px line, passed steps checked | An ordered list |
| Calendar grid | Flag for deadlines, bars for events | Arrow keys move by day |

---

## 7. Voice

Friendly, short, direct. No hype. Use the exact strings in section 13 of the UX book.

---

## 8. Code tokens

This block is the source of truth for the app. Tailwind and components read these variables.

```css
:root {
  --font-display: "Fraunces", Georgia, serif;
  --font-sans: "Inter", system-ui, sans-serif;

  --bg: #F8F8FA;
  --surface: #FFFFFF;
  --surface-sunken: #F0F0F4;
  --border: #E3E3E9;
  --border-strong: #85858F;
  --text: #18181F;
  --text-muted: #545463;
  --accent: #4F46E5;
  --accent-hover: #4338CA;
  --accent-subtle: #EEF2FF;
  --on-accent: #FFFFFF;

  --success: #166534;  --success-bg: #ECFDF3;  --success-border: #BBF7D0;
  --info: #075985;     --info-bg: #EFF8FF;     --info-border: #BAE6FD;
  --warning: #92400E;  --warning-bg: #FFF8EB;  --warning-border: #FDE68A;
  --danger: #B91C1C;   --danger-bg: #FEF2F2;   --danger-border: #FECACA;

  --type-hackathon: #7C3AED;
  --type-designathon: #DB2777;
  --type-conference: #2563EB;
  --type-expo: #0F766E;
  --type-workshop: #A16207;
  --type-competition: #C2410C;
  --type-meetup: #4D7C0F;

  --space-1: 4px;  --space-2: 8px;  --space-3: 12px; --space-4: 16px;
  --space-6: 24px; --space-8: 32px; --space-12: 48px;

  --radius-sm: 8px; --radius-md: 12px; --radius-lg: 16px; --radius-full: 999px;

  --shadow-1: 0 2px 8px rgb(24 24 31 / 0.08);
  --shadow-2: 0 8px 24px rgb(24 24 31 / 0.12);
  --shadow-3: 0 16px 48px rgb(24 24 31 / 0.18);

  --duration-fast: 150ms; --duration-base: 200ms; --duration-slow: 250ms;
  --ease-out: cubic-bezier(0.2, 0, 0, 1);
}

[data-theme="dark"] {
  --bg: #111116;
  --surface: #18181F;
  --surface-sunken: #22222B;
  --border: #2F2F3A;
  --border-strong: #6E6E7E;
  --text: #F0F0F4;
  --text-muted: #B4B4C0;
  --accent: #A5B4FC;
  --accent-hover: #C7D2FE;
  --accent-subtle: #23234A;
  --on-accent: #18181F;

  --success: #86EFAC;  --success-bg: #0F2A1A;  --success-border: #1F5133;
  --info: #7DD3FC;     --info-bg: #0C2536;     --info-border: #164A66;
  --warning: #FCD34D;  --warning-bg: #2E2208;  --warning-border: #5C4310;
  --danger: #FCA5A5;   --danger-bg: #331316;   --danger-border: #6B242A;

  --type-hackathon: #C4B5FD;
  --type-designathon: #F9A8D4;
  --type-conference: #93C5FD;
  --type-expo: #5EEAD4;
  --type-workshop: #FDE047;
  --type-competition: #FDBA74;
  --type-meetup: #BEF264;
}
```
