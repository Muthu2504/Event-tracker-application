'use client';

import { TriangleAlert } from 'lucide-react';
import { StatusScreen } from '@/components/StatusScreen';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="page">
    <StatusScreen icon={TriangleAlert} alert title="Something went wrong" action={{ label: 'Try again', onClick: reset }}>
      It’s us, not you. Your saved events are safe.
    </StatusScreen>
    </div>
  );
}
