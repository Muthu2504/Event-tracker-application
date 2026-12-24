'use client';

import { CircleAlert, X } from 'lucide-react';
import { useEffect, useRef } from 'react';

/** Stands right under the row (`.opt`) it is about. Stays until it is closed, solved, or that row is changed again. */
export function InlineError({ text, again, onClose }: { text: string; again?: () => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  // Near the bottom of a phone it would open behind the bar.
  useEffect(() => box.current?.scrollIntoView?.({ block: 'nearest' }), []);
  return (
    <div className="opt-error" role="alert" ref={box}>
      <CircleAlert size={18} aria-hidden />
      <div>
        <span>{text}</span>
        {again && <button type="button" className="text-btn" onClick={(e) => {
          // This button is about to go, so the keyboard returns to the row.
          e.currentTarget.closest('.opt-error')?.previousElementSibling?.querySelector<HTMLElement>('button, input')?.focus();
          again();
        }}>Try again</button>}
      </div>
      <button type="button" className="toast-close" aria-label="Close" onClick={onClose}><X size={18} aria-hidden /></button>
    </div>
  );
}
