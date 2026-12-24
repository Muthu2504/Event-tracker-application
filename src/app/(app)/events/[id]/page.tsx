import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EventPage } from '@/components/events/EventPage';
import { currentStore } from '@/lib/server/supabase';
import { loadScreen, type SearchParams } from '../../load-screen';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const event = await (await currentStore()).getEvent((await params).id);
  return { title: event?.title ?? 'Event not found' };
}

export default async function EventRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { events, userTz, now, actions, practice, emailsOn } = await loadScreen(Promise.resolve({} as Awaited<SearchParams>));
  if (!events.some((e) => e.id === id)) notFound();
  return <EventPage events={events} eventId={id} userTz={userTz} now={now} actions={actions} practice={practice} emailsOn={emailsOn} />;
}
