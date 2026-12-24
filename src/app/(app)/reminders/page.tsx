import { redirect } from 'next/navigation';

/** Reminders live in Settings now. Links in emails already sent still arrive. */
export default function RemindersPage() {
  redirect('/settings');
}
