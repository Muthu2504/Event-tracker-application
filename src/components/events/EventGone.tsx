import { CalendarX2 } from 'lucide-react';
import { StatusScreen } from '@/components/StatusScreen';

/** An event that was deleted, whether before you came or while you were on it. */
export function EventGone() {
  return (
    <div className="page">
      <StatusScreen icon={CalendarX2} title="This event isn’t here" action={{ label: 'See all events', href: '/events' }}>
        It may have been deleted, or it belongs to another account.
      </StatusScreen>
    </div>
  );
}
