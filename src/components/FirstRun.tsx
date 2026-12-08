'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Creates the settings on first visit, using the browser's timezone. */
export function FirstRun({ loadSettings }: { loadSettings: (timezone: string) => Promise<unknown> }) {
  const router = useRouter();
  useEffect(() => {
    loadSettings(Intl.DateTimeFormat().resolvedOptions().timeZone).then(() => router.refresh(), () => {});
  }, [loadSettings, router]);
  return null;
}
