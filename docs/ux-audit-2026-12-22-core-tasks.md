# Pinned: UX audit, core tasks

Date: 2026-12-22. Method: `senior-ux-auditor`. Type: hybrid (hands-on use of the running app, plus code reading). This continues `ux-audit-2026-12-22.md`, which viewed the screens but did not save, register or delete anything. IDs carry on from it (UX-12 onward).

An expert inspection, not user research. No app code changed. All test events were made in a separate copy of the app, not in your data.

## 1. Executive summary

**Product:** a personal tracker that shows the next event deadline and emails you before it. **User:** someone who saves design and tech events and forgets the deadlines.

**Verdict: not ready on one critical journey, "add an event and be reminded in time".** The screens are calm and clear, but in three common cases the app does not keep its promise "Never miss a deadline".

**Largest risks**
1. An event saved with only a start date gets no reminder at all (UX-12).
2. An event saved with only a deadline has no "Mark as registered" button on its page (UX-13).
3. Home can show the wrong "next deadline" (UX-14).

**New findings:** 3 S3, 3 S2, 4 S1. **From the earlier audit:** 7 of its 11 seen again and still open; UX-05 partly rechecked; UX-09 to UX-11 look unchanged on screen.

**Overall score withheld:** receiving a reminder email is a primary journey and could not be tested.

**What would change the verdict:** fix UX-12 to UX-14, then see one real reminder email arrive and work.

## 2. Scope and coverage

Environment: Windows, Chrome, local development server, practice mode (no accounts, no email). Desktop 1536px wide, and 360px frames for phone layout.

| Journey | Main path | Also covered |
| --- | --- | --- |
| See the next deadline (Home) | Completed, wrong answer in one case | Dark colours, phone width |
| Add from a link | Completed with `example.com` (title only) | Invalid link |
| Add by hand | Completed, 3 events | Empty title, bad link, past date, leaving with unsaved text |
| Mark registered on the event page | Completed; impossible for deadline-only events | Switched off again |
| Delete | Completed | Undo |
| Reminders list | Viewed | Removing one not tested |
| Calendar feed | Opens and lists events | Not added to a real calendar |
| Settings | Viewed | Changing them not tested |
| Sign-in, real emails, working email buttons | Not tested | Needs live services |

Not tested: a real event page with dates, screen reader, zoom, offline, slow network, first-visit empty state, a physical phone, "I've registered" on Home, editing an event.

Existing checks: 423 of 423 automated tests pass, and type checking is clean. The problems below are therefore in the intended rules, not broken code.

## 3. Scorecard (0 to 4, provisional)

| Dimension | Weight | Rating | Evidence | Confidence |
| --- | --- | --- | --- | --- |
| Task success | 20 | 1 | UX-12, UX-13, UX-14 | High |
| Navigation | 12 | 3 | Four clear places; duplicated links (UX-08) | High |
| Interaction and recovery | 12 | 2 | Delete has undo; status change is silent (UX-16) | High |
| Content | 8 | 2 | UX-02, UX-13 wording | High |
| Visual and responsive | 10 | 2 | Button covers rows (UX-01); no sideways scroll at 360px | High |
| Consistency | 8 | 2 | Screens disagree on reminders (UX-03) | High |
| Accessibility | 12 | 2 | Logical Tab order on Home, skip link; form errors not linked (UX-17) | Medium |
| Learnability | 6 | NT | First visit not tested | |
| Trust | 5 | NT | Emails not tested | |
| States and resilience | 5 | NT | Offline and slow network not tested | |
| Business alignment | 2 | 1 | Core promise fails in common cases | Medium |

Rated weight: 84 of 100. The aggregate is still withheld because a primary journey is untested.

## 4. New findings

| ID | Problem | Screen | Sev | Pri | Effort | Confidence |
| --- | --- | --- | --- | --- | --- | --- |
| UX-12 | An event with only a start date is never reminded | Add, Home | S3 | P1 | M | High |
| UX-13 | A deadline-only event cannot be marked registered on its page | Event | S3 | P1 | S | High |
| UX-14 | Home skips a submission deadline if you have not marked "registered" | Home | S3 | P1 | S | High |
| UX-15 | An event whose registration has closed stays in "Coming up" | Home | S2 | P2 | S | High |
| UX-16 | Changing status on the event page gives no message or undo | Event | S2 | P1 | S | High |
| UX-17 | Form errors are not connected to their fields | Add, Edit | S2 | P2 | S | High (code), Medium (impact) |
| UX-18 | The add address stays after closing, so a refresh reopens the form | Home | S1 | P3 | XS | High |
| UX-19 | Every page has the same browser title, "Pinned" | All | S1 | P3 | XS | High |
| UX-20 | A wrong link is accepted at step 1 and only rejected at Save | Add | S1 | P3 | XS | High |
| UX-21 | Several phone controls are only 32px tall | All | S1 | P3 | XS | Medium |

### UX-12: An event with only a start date is never reminded
- **Seen:** added a link, set the start to Dec 28 at 6 PM, saved. Message: "Saved. No reminders will be sent." There was no button to fix it.
- **Cause:** start reminders apply only to "registered" events (`src/lib/domain/reminders.ts:41`). The link reader can find start dates but never a registration deadline (`src/lib/domain/page-info.ts`), so a pasted link is likely to end up here. The "Add date" offer is skipped because a start date exists (`src/components/events/Notices.tsx:22`).
- **Impact:** the main way of adding events can lead to silence. The person reasonably believes Pinned is watching the event.
- **Change:** if there is a start date but no deadline, email before the start. After reading a link with no deadline, ask "When does registration close?" with a "Not sure" choice.
- **Accept:** given an event with only a future start date, when it is saved, then at least one reminder is planned, or the message offers "Add deadline".

### UX-13: A deadline-only event cannot be marked registered on its page
- **Seen:** added a title and "Registration closes Dec 30", the default short form. The event page shows "Register by Wed, Dec 30" and only an "Add to calendar" button. A submission-only event says "You haven't registered yet" with no action at all.
- **Cause:** the button needs a start or end date (`src/components/events/EventPage.tsx:89` and `:288`).
- **Impact:** the person registers, cannot say so, and keeps being reminded. The only ways round are waiting until the event is the main one on Home, or adding a start date.
- **Change:** show the button for every event that is not over.
- **Accept:** given an event with a title and one future deadline, then "Mark as registered" is visible on its page.

### UX-14: Home skips a submission deadline
- **Seen:** a contest was due tomorrow at 8 AM. Home's "Your next deadline" still showed a workshop starting at 10 AM that I was already registered for. The contest was a small row below.
- **Cause:** submissions count only when the status is "registered" (`src/lib/domain/focus.ts:32`). Many contests have no separate registration.
- **Impact:** Home gives the wrong answer to its one question, in the case with the most at stake.
- **Change:** count a submission deadline when the event has no registration date. When both exist, keep today's rule.
- **Accept:** given a saved event with only a submission date, when that date is the earliest, then it is the main item on Home with "Open submission" when it has a link.

### UX-15: A closed event stays in "Coming up"
- **Seen:** an event with registration closed on Dec 20 shows in "Coming up" on Dec 22 as "Dec 20". All events files the same kind of event under "Earlier" (code). It was also saved without a warning that the date had passed.
- **Change:** use the "Earlier" rule on both screens, and show "This date has passed" beside the field.
- **Accept:** no row in "Coming up" shows only a past date.

### UX-16: Status changes are silent
- **Seen:** pressing "Mark as registered" changed the page but showed no message; pressing again quietly undid it. This confirms the code-only part of UX-05. Home already does it properly: its code shows "Marked as registered." with Undo.
- **Change:** reuse that message on the event page.
- **Accept:** every status change shows a message with Undo, and a screen reader can announce it.

### UX-17: Form errors are not connected to fields
- **Seen:** after a failed save, the red fields have no `aria-describedby`, and the code does not move focus to the first problem (`src/components/events/EventForm.tsx:177`). Relevant to WCAG 3.3.1 and 1.3.1; not tested with a screen reader.
- **Change:** link each message to its field and focus the first one with a problem.
- **Accept:** on a failed save, focus lands on the first problem field and its message is read out.

### UX-18 to UX-21
- **18:** clear `?add=1` from the address when the form closes or saves.
- **19:** use titles such as "Reminders · Pinned" and the event's name.
- **20:** say "That doesn't look like a link" at step 1 and keep "Add by hand" beside it.
- **21:** Log in, Menu, List/Calendar and the remove (X) buttons measured 32px tall at 360px. That is above the 24px WCAG 2.2 AA minimum, so this is comfort, not a failure. Aim for 44px on phones.

## 5. Earlier findings, rechecked

| ID | Status today |
| --- | --- |
| UX-01 Add button covers rows | Open. Also, messages now cover the Add button and the row beneath |
| UX-02 "Next deadline" label on a start time | Open |
| UX-03 Reminder screens disagree | Open. Seen on a second event: "email today" and "None upcoming" |
| UX-04 Calendar hides what is on | Open |
| UX-05 Status hard to read | Open; see UX-16 |
| UX-06 "Log in" and "Sign out" both shown | Open |
| UX-07 Square corners on the add dialog | Open |
| UX-08 Repeated navigation | Open |
| UX-09 to UX-11 | Look unchanged on screen |
| Dec 16, F1: calendar feed and email page errors | Resolved here: the feed opens and lists events; the email page loads for an invalid link. A valid email button is not retested |
| Dec 16, F8: typed text lost on closing | Resolved: it asks "Discard what you typed?" |

## 6. What works, keep it

- Typing a date in plain form ("28 Dec 2026, 6 PM") works.
- Delete returns to Home with a working Undo.
- Leaving the form asks before throwing away typing.
- After saving, the message names the exact reminder days ("Dec 27 and Dec 29").
- All events is easy to scan, and dark colours hold up on the four main screens.

## 7. Order of work

| Order | Items | Why | Effort |
| --- | --- | --- | --- |
| 1 | UX-13, UX-14 | Small rule changes that repair the core task | S |
| 2 | UX-12 | Repairs the promise for pasted links; needs a decision, below | M |
| 3 | UX-02, UX-03, UX-16 | Screens say the right thing and confirm it | S |
| 4 | UX-01, UX-04 | Nothing hidden | S to M |
| 5 | UX-15, UX-17, then the S1 items | Cleanup | XS to S |

**Decision needed for UX-12:** should Pinned email about the start of an event you saved but have not registered for? I recommend yes, one email, only when no deadline is known.

## 8. How to check the fixes

1. Paste a real event link, save, and confirm a reminder is planned.
2. Add a title and closing date only, open it, mark registered, then undo.
3. Add a contest due tomorrow with no registration date. Home should lead with it.
4. Compare the next email on the event page and the Reminders page.
5. With live services: receive one real reminder and use its button.
6. Watch 3 to 5 people add an event and say what they expect Pinned to do next.
