'use client';

import { MenuSelect } from '@/components/ui/MenuSelect';
import { EVENT_TYPES, type EventType } from '@/lib/domain/types';
import { TYPE_LABEL } from './labels';

export function TypeMenu({
  value, counts, onChange,
}: {
  value: EventType | undefined;
  counts: (type: EventType | undefined) => number;
  onChange: (type: EventType | undefined) => void;
}) {
  return (
    <MenuSelect menuLabel="Event type" value={value ?? ''}
      options={() => [undefined, ...EVENT_TYPES].map((type) => ({
        value: type ?? '', text: type ? TYPE_LABEL[type] : 'All types', count: counts(type),
      }))}
      onChange={(type) => onChange((type || undefined) as EventType | undefined)}>
      {value ? TYPE_LABEL[value] : 'All types'}
    </MenuSelect>
  );
}
