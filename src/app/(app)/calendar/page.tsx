import { LibraryScreen, type SearchParams } from '@/components/LibraryScreen';

export default function CalendarPage({ searchParams }: { searchParams: SearchParams }) {
  return <LibraryScreen searchParams={searchParams} view="calendar" />;
}
