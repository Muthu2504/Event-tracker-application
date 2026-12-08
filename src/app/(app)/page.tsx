import { LibraryScreen, type SearchParams } from '@/components/LibraryScreen';

export default function EventsPage({ searchParams }: { searchParams: SearchParams }) {
  return <LibraryScreen searchParams={searchParams} view="list" />;
}
