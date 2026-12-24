# Next date on the events list (approved 2026-12-15)

**Why:** the date tile showed a deadline or the event day with no label, and "Registered" hid a submission deadline.

**Constraint from the owner:** the home screen stays minimal, with low cognitive load.

**Approaches considered** (mockup: `design-next-date.html`)
- **A (chosen):** the tile shows your next date, labelled Closes, Due or Starts. Dates read in the order you act.
- **B:** the tile always shows the event day, with the deadline in a second line. Rejected: dates jump around and rows get taller.

**Rules**
- Registered with a submission ahead: the next date is the submission, even if the event starts first.
- One signal on the right of a row: a pill for your own deadline within 3 days, otherwise the status word, otherwise the countdown as before.
- If the event starts before that submission and within 3 days, the detail line adds "Starts tomorrow" (or today, or the weekday).
- No label on past or skipped events.
- The details panel, calendar and reminders do not change.
