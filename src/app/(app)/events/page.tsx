import type { Metadata } from 'next';
import { AllEvents } from '@/components/events/AllEvents';
import { loadScreen, type SearchParams } from '../load-screen';

export const metadata: Metadata = { title: 'Events' };

export default async function EventsPage({ searchParams }: { searchParams: SearchParams }) {
  const { search, emails: _emails, emailsOn: _emailsOn, practice: _practice, ...screen } = await loadScreen(searchParams);
  return <AllEvents {...screen} search={search.toString()} initialView={search.get('view') === 'calendar' ? 'calendar' : 'list'} />;
}
