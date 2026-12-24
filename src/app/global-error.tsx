'use client';

import { TriangleAlert } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { StatusScreen } from '@/components/StatusScreen';
import './globals.css';
import './daylight.css';

/** Replaces the whole page when even the layout fails, so it brings its own document. */
export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main className="centered">
          <div className="status-wrap">
            <p className="brand"><Logo /></p>
            <StatusScreen icon={TriangleAlert} alert title="Something went wrong." action={{ label: 'Try again', onClick: reset }}>
              Your events are safe. Try again, and if it keeps happening, reload the page.
            </StatusScreen>
          </div>
        </main>
      </body>
    </html>
  );
}
