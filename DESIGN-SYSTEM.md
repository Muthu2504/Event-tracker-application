# Pinned design system: Daylight

Calm, and only as loud as the date is near. The approved prototype is `docs/superpowers/wireframes/2026-12-22-daylight.html`.

## 1. Ideas

- **Colour means time left.** Coral: 3 days or less. Gold: 10 days or less. Blue: later. Green: you are registered and only the event is ahead. These four are never used as decoration, and always come with words. A day gone by has no colour. On Home the time left stands on its colour, in dark text.
- **One date at a time.** Each screen leads with the one date that matters now, in a sentence: "Register by Thursday 7 January".
- **One main button** on a screen, in one flat colour. No gradients on buttons.
- **States are not buttons.** "You're registered" is a panel with a tick; taking it back is a text button.
- **Soft corners, never pills.**
- Red text is only for a deadline of yours within 3 days, and for mistakes and wrong-looking dates in a form.

## 2. Type

| Use | Font | Size and weight |
|---|---|---|
| Home title | Funnel Display | 38 to 66px, 600, fitted to its column (32px on a phone) |
| Page title | Funnel Display | 52px, 600 (38px) |
| Event headline | Funnel Display | 34px, 600 (27px) |
| Dialog title | Funnel Display | 26px, 600 |
| Section title | Funnel Sans | 18px, 650 |
| Text | Funnel Sans | 16px, 400; labels 600 |
| Small text | Funnel Sans | 13 to 15px, never smaller |
| The name "Pinned" | Plus Jakarta Sans | 21px, 700 |

## 3. Size and space

- Every control is at least 44px high, 48px for the main ones on a phone. A choice inside a group is 40px with a mouse and 44px on a phone.
- The page edge is 40px, 20px on a phone. The top bar is 72px, 60px on a phone, where Home, Events and the account sit in a 70px bar at the bottom. Add event floats above it on Home and Events: 56px, soft corners, 20px from the edge. Nothing else goes in that corner, and short messages come in above it.
- The layout changes at 1000px and 760px. Below 560px of height (200% zoom, a phone on its side) Home is a plain page that scrolls.
- Nothing sits on top of a list or a button. "Add event" lives in the bar.

## 4. Parts

- **Buttons:** `.btn.main` (one per view), `.btn.alt` (outline), `.btn.bad` (confirms something destructive), `.text-btn`, `.icon-btn`.
- **Fields:** the label is bold, your own text is dark and medium weight, and a prompt in an empty field is lighter and regular. A prompt says what to do ("Add date and time"), never an example that could be taken for a value.
- **Doubts, not errors:** when a date looks wrong (it has passed, the event is already over, or it closes after the start) or a message's date is unclear, ask under that field with a warning icon. A date that looks wrong is red, with a red outline and no "Filled in" mark, and the box at the top says so in red too. An unclear date is a plain question in normal text. Neither stops the save.
- **Time left on phone rows:** first on the second line, on the left, so the round "+" never covers it.
- **Pages behind an email button:** say what, when, and what the button does before it is pressed; say "remind", never "snooze".
- **Filling in for someone:** always answer a paste with a box under the field: reading, filled in, or could not read. Each filled field carries a green "Filled in" mark until it is changed. When a picture leaves the device, say so before it is chosen; sample details are never shown as real ones.
- **Choices:** `.seg` for one of a few views, `.days` and `Choices` for picking, `.switch` for on or off at once.
- **Dialogs:** `Dialog` is a sheet from the bottom on a phone. `Confirm` asks one question in the middle; the safe answer has the focus.
- **Messages:** bottom centre, with Undo whenever something can be undone. They wait while the pointer or keyboard is on them. A simple save shows “✓ Saved” beside the setting instead. A setting that fails to save says so right under it, never over it. The error stays until it is closed or solved, and offers “Try again” when that can help.
- **Log in:** Google, or a six digit code by email; no passwords. The same steps make an account. A reason (cancelled, logged out, not allowed) stands above the buttons, a mistake in the code under its boxes. Boxes turn red only when what was typed is wrong.
- **Activity:** every reminder email by day, `Coming up` with a switch each, and `Past`. The days and time they go out are set in Settings, Emails.
- **Nothing here:** `Empty`, the same everywhere: a neutral mark, a title, one sentence on what would fill it, and a button only when it leads somewhere that isn’t already in view. Never a bare line of text.
- **Whole-page messages:** `StatusScreen`: one neutral mark, a short title without a full stop, one sentence, one button.
- **Pictures:** `Art` draws an event's own picture from its title in its time colour, with the organiser's image over it when there is one.
- **Dates:** "Thu 24 Dec", "6 PM". The year only when it could be mistaken. Your own time first, the event's local time below.

## 5. Movement

Short and only to show where things went: 150ms for a control, 250ms for a dialog. On Home one push of the wheel moves one event. With "reduce motion" on, nothing animates.

## 6. Tokens

`src/app/tokens.css` is exactly this block; a test compares the two and checks the contrast.

```css
:root {
  /* Page and surfaces. The sky (sky, haze, floor) is the background of Home only. */
  --bg: #FBFCFE;
  --surface: #FBFCFE;
  --surface-sunken: #E4ECF5;
  --raised: #FBFCFE;
  --sky: #CFE1F1; --haze: #F7EEE6; --floor: #EDF3F9; --fog: #E0E9F1;

  --text: #12233D;
  --text-muted: #4A5D77;
  --placeholder: #64758C;
  --border: #C6D3E1;
  --border-strong: #71849C;

  /* The one main button: navy in light, cream in dark. */
  --accent: #17233F;
  --accent-hover: #2A3B63;
  --on-accent: #FFFFFF;

  --urgent: #B4351A;
  --success: #1E7A5C; --success-bg: #DDF3E8; --on-success: #FFFFFF;
  --danger: #BE1E2D; --danger-hover: #9C1523; --danger-bg: #FCE6E7; --on-danger: #FFFFFF;

  /* Time left. The same in both themes; the text on them is always --tone-text. */
  --tone-now: #FF9579; --tone-soon: #FFCB6B; --tone-later: #A8D1F0; --tone-set: #9FDBBF; --tone-text: #12233D;

  --radius-1: 7px; --radius-2: 12px; --radius-3: 18px; --radius-4: 24px;

  --shadow-menu: 0 18px 50px rgb(18 35 61 / 0.28);
  --shadow-dialog: 0 30px 90px rgb(18 35 61 / 0.38);
  --scrim: rgb(12 23 40 / 0.5);

  --control: 44px; --gutter: 40px; --bar-h: 72px; --tabs-h: 0px;

  --ease: cubic-bezier(0.22, 0.8, 0.24, 1);
  --fast: 150ms; --base: 250ms;
}

/* Smoother corners where the browser can draw them. */
@supports (corner-shape: squircle) {
  :root { --radius-1: 12px; --radius-2: 21px; --radius-3: 32px; --radius-4: 46px; }
}

[data-theme="dark"] {
  --bg: #14223A;
  --surface: #14223A;
  --surface-sunken: #20314D;
  --raised: #223452;
  --sky: #0C1728; --haze: #243047; --floor: #132138; --fog: #1A273D;

  --text: #EAF1FA;
  --text-muted: #A3B4CB;
  --placeholder: #93A5BD;
  --border: #2C3E5A;
  --border-strong: #6F84A3;

  --accent: #FFEBD3;
  --accent-hover: #FFF3E4;
  --on-accent: #17233F;

  --urgent: #FF9D82;
  --success: #6CCBA4; --success-bg: #17403A; --on-success: #0C1728;
  --danger: #FF8C8C; --danger-hover: #FFA9A9; --danger-bg: #472433; --on-danger: #2B0A10;

  --shadow-menu: 0 18px 50px rgb(0 0 0 / 0.5);
  --shadow-dialog: 0 0 0 1px #3B5174, 0 30px 90px rgb(0 0 0 / 0.5);
}

@media (max-width: 760px) {
  :root { --control: 48px; --gutter: 20px; --bar-h: 60px; --tabs-h: 70px; }
}
```

## 7. Patterns added after the audit

- **What leads Home:** the nearest thing left to do. What is on now, and today’s plan step, are small lines under the buttons. On a phone only the first of them shows.
- **Unsaved typing** stays on the device for 14 days. After a reload, a message offers “Continue adding …?”. It is forgotten on save, discard, clear and log out.
- **Messages name the event** and lead somewhere: Undo, Add date or See event. One action each.
- **Focus:** when a pressed button leaves the screen, the keyboard goes to the title that took its place.
- **Plan:** up to five dated steps, only when a submission is ahead. Late steps use `--urgent`.
- **Deleting for good** asks in the centred question, says what is erased, and points to the download.

## 8. Files

`tokens.css` holds values, `globals.css` the shared parts, `daylight.css` the screens. Emails cannot use tokens, so `lib/server/email.ts` repeats the light colours.
