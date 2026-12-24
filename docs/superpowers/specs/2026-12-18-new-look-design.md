# Pinned: the new look

Date: 2026-12-18. Status: waiting for approval. Mockups the owner chose from are in `.superpowers/brainstorm/48531-1797568392/content/` (`ticket-quiet.html` is the approved one).

## Why

The owner showed Pinned to friends and colleagues. They found it plain and said "nothing here is new". The owner likes the look of Luma (event pages and lists) and wants Pinned to feel stylish, modern and professional for a younger audience, with a look that is its own. Their words: change "the complete UI style" for "the entire application", "unique", and not "color color everywhere", because that is distracting.

This changes how Pinned looks and is laid out. It does not change what Pinned does.

## Goals

- A complete new look across every screen: Events, the event panel, Add and Edit event, Calendar, Reminders, Settings, sign-in, status and error screens, phone layout and dark mode.
- A look that is recognisably Pinned: **every event is a ticket** (see "The idea"). It matches the logo, which is a ticket stub.
- Quiet. Colour appears only where it means something (see "Colour").
- The home screen stays minimal and low in cognitive load. Nothing is added to it.
- Accessible: contrast of at least 4.5:1 for text, visible keyboard focus everywhere, reduced motion respected, readable in forced-colours mode.

## Non-goals

- No change to features, data, reminders, emails or what each screen can do.
- No new screens, no new information on the home screen, no social or sharing features.
- Not a rebuild of the app's structure: same routes, same components where possible.

## Anti-goals (a failure even if it works)

- Colour on many elements at once (the first and second mockups failed this).
- Decoration that competes with the event titles and dates.
- Motion that distracts or that cannot be turned off.
- A look that needs the cover images to work. Most events will have none.

## The idea: every event is a ticket

An event row is a ticket:
- **Stub** on the left: month in small capitals over the day in large bold type.
- **Tear line:** a dashed vertical line between stub and body, with a round notch cut from the top and bottom edge at the line.
- **Body:** title (bold, tight), then one meta line (place, organizer or when), then one status line.
- **Cover** on the right, a rounded 66 px square, only when the event has an image. No placeholder or icon when it has none.
- **Status as a stamp:** "Registered" and "Attended" are shown as a small rubber stamp: square-ish outline, capitals, tracked, tilted 3 degrees. Everything else is a plain word with a small dot.
- **Selected:** a thin violet outline around the whole ticket shape.

The event panel is a "ticket opened out": cover (shown whole in a 2:1 frame as built today), title, organizer, a neutral **countdown tile** with large type ("in 2 days"), then the actions.

## Colour: the quiet rule

Neutral everywhere. Colour only for three things:
1. **One violet accent** for the primary action (one at a time, as today), the selected ticket outline, focus rings and links.
2. **Urgency:** a deadline that is close uses a warm orange for its text and dot. Nothing else is orange.
3. **Event cover pictures**, which bring their own colour.

No gradients on interface surfaces, no pastel washes, no coloured pills or badges, no tinted countdown block. The logo mark is one flat colour (the ink colour), not the gold-to-red drawing. The logo drawing itself in `Logo.tsx` and the favicon are unchanged unless the owner asks.

### Values (starting values; the builder checks contrast and adjusts)

| Token | Light | Dark |
| --- | --- | --- |
| bg | `#F7F7F9` | `#0F0F13` |
| surface | `#FFFFFF` | `#17171D` |
| surface-sunken | `#ECECF0` | `#1F1F27` |
| border | `#E7E7EC` | `#2E2E38` |
| tear line | `#DCDCE3` | `#2E2E38` |
| text | `#17161D` | `#F1F0F6` |
| text-muted | `#6B6A76` | `#9B9AA7` |
| accent | `#5B46E5` | `#8B7BFF` |
| on-accent | `#FFFFFF` | `#0F0F13` |
| urgent text / dot | `#B4410A` / `#E0561A` | `#FF9A62` / `#FF7A3C` |

Existing success, info, warning and danger tokens stay for form feedback and are otherwise rarely seen.

## Shape and depth

- Tickets and cards: 16 px radius, a 1 px outline instead of soft shadows. Raised things (menus, toasts, dialogs) keep a shadow.
- **Buttons and the segmented controls are pills** (fully round). Fields stay 12 px. This changes the current rule that full rounding is for status labels only.
- The top navigation is a **floating pill**, centred: logo, four links, search, and the violet "Add event" button inside the pill. The active link has a light grey fill, not colour.
- Headings: large, bold, tight tracking (page title about 38 px on desktop, 28 px on phones). Plus Jakarta Sans for headings and the wordmark (already used for the wordmark), Inter for everything else. The builder confirms the fonts load and fall back without a layout jump.

## Screens

| Screen | What changes |
| --- | --- |
| Events list | Ticket rows as above. The existing groups ("Happening now", "This week", "Next two weeks", "Later") stay as small muted headings. Filters and search keep their behaviour; they take the pill styling. Empty and first-run states use the same quiet style. |
| Event panel | The opened-out ticket above. Side panel on wide screens, full screen on phones, as today. Timeline and reminders tabs restyled, not restructured. |
| Add / Edit event | The dialog keeps its fields and order. Pill buttons, quieter fields, the "reading the page" line stays. |
| Calendar | Neutral month grid. Event marks are neutral pills; a close deadline uses the urgent orange. The selected day uses the violet outline. |
| Reminders | Rows use the same stub-and-tear shape, with the send date on the stub, so the app feels like one system. |
| Settings | Plain cards with 1 px outlines and the pill controls. |
| Sign-in and status screens | Centred card; the sign-in card may use the ticket shape with notches. |
| Phone | Same tickets, smaller stub (62 px). Bottom navigation is a floating dark pill with four items; the active item is white. Header keeps logo, search, add. |
| Dark mode | The dark values above; tickets keep their outline, not shadows. |

## Motion

Small and rare, all removed under reduced motion except fades:
- Tickets lift 1 px on hover and press down slightly on click.
- When an event is marked registered, the stamp "lands" (a 200 ms scale and fade). This is the one playful moment.

## Constraints and risks

- `DESIGN-SYSTEM.md` is the source of truth and `tests/tokens.test.ts` requires `src/app/tokens.css` to equal its code block. Both change together, and the document's rules are rewritten to match this design (radii, "colour where", nav, ticket row).
- **The notches are cut with a CSS mask, and a mask also clips outlines and focus rings.** The outline, selected state and keyboard focus ring must therefore be drawn on a wrapper outside the mask (for example with `filter: drop-shadow`) and verified visible, including in forced-colours mode. Where masks are unsupported, the ticket falls back to a plain rounded card.
- The whole row is one click target through a stretched button. That stays.
- Many tests assert on text and roles, which should survive; tests that assert class names or the previous structure are updated as part of each step.
- Contrast: every text and control colour is checked in light and dark, including muted text on the page background and white text on the accent.
- The change is large. It is delivered in steps that each leave a working app (see the plan, to be written after approval): tokens, then shell and navigation, tickets and the panel, dialogs and forms, Calendar, Reminders, Settings and sign-in, phone and dark mode, polish.

## Approaches considered

1. **Re-colour only.** Quickest, but cannot produce the timeline and ticket structure that make it look new.
2. **Re-colour plus a rebuilt Events list**, with the other screens inheriting the look. Recommended to start with.
3. **Redo every screen.** **Chosen by the owner**, because they want the whole application changed and consistent.

Identity ideas considered: ticket stub (**chosen**) and pinboard (paper cards, tilted, coloured stickers; rejected as less formal and busy in long lists). Colour: Luma-style soft wash, then pastel, then **quiet neutral** (chosen after the first two were called "too colourful" and "distracting").

## Left to the builder

Exact spacing, type scale and breakpoints (within the sizes above); icon choices; the stamp's exact artwork; the focus-ring and selected-outline technique; font loading; the order of work inside each step; updating tests.

## Calls made after the builder check

These were open questions from a reviewer. They are my decisions, not the owner's, and are marked so the owner can change them.

1. **Urgency (my call).** Keep today's four tiers and their words ("2 days left", "Closes today"); only the colour changes. Beyond 14 days and 4 to 14 days: plain neutral text. 1 to 3 days: the warm orange text and dot. Under 24 hours: the same orange, bold, with the clock icon. The words carry the meaning, so urgency stays readable without colour. The info and danger tones are no longer used in rows, the panel or the Calendar.
2. **What a row shows (my call).** Stub: the event's next date as it works today (`nextDate`: registration close, submission, or start). An event with no date shows a dash on the stub and "No date yet" as its status line. Meta line: kind and place, as today. Status line: for a registered or attended event the stamp; for anything else the deadline wording from point 1. An event that starts today or is on now keeps "Today" and "On now". The Reminders rows put the send date on the stub.
3. **Status is not changed from the row (checked in the code).** A row has one control, the whole-row button that opens the panel. The stamp and the status words are text, not buttons, so no touch-target or focus-order issue arises. Status changes only in the panel. Saved shows nothing; Interested is a plain word with a neutral dot; Skipped is muted text; Attended is a stamp like Registered, with a double outline to tell them apart. The stamp "lands" in the panel when status becomes Registered, and the row shows its stamp when the list refreshes.
4. **Other coloured meanings (my call).** The extraction-confidence dots stay (green, amber, grey) as a documented exception, since they carry information. The words Found, Guessed and Missing are always shown beside them.
5. **Calendar marks (my call).** Neutral pills. A close deadline is the orange text and dot on a neutral pill, as in the rows, never an orange pill.
6. **Checking the ticket shape (my call).** By hand in a real browser, in light, dark, forced-colours and 200 percent zoom, plus an automated test that the outline and focus ring are drawn on the wrapper. No screenshot test suite is added.
7. **Long titles and tall rows (my call).** Titles wrap to two lines then cut off, as today. The notches sit at the row's top and bottom edges and the tear line is at a fixed distance from the left, so any row height works. Large text makes the row taller, never wider.
