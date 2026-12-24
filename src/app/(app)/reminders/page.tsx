import { redirect } from 'next/navigation';

/** Reminders are listed under Activity now. Links in emails already sent still arrive. */
export default function RemindersPage() {
  redirect('/activity');
}
