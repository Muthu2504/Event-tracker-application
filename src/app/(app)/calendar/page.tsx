import { redirect } from 'next/navigation';

/** The calendar is a view of All events now. Old links and bookmarks still arrive. */
export default function CalendarPage() {
  redirect('/events?view=calendar');
}
