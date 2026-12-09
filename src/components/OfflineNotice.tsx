'use client';

import { WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';

/** A slim bar, not a screen: you can still read what is loaded. Fixed, so nothing shifts. */
export function OfflineNotice() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  if (!offline) return null;
  return (
    <div className="offline" role="status">
      <WifiOff size={16} aria-hidden="true" /> You&apos;re offline. Changes won&apos;t save until you&apos;re back.
    </div>
  );
}
