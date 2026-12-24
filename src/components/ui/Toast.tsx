'use client';

import { X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

/** Hides itself, but not while the pointer or keyboard is on it. */
export function Toast({
  message, seconds, onClose, action,
}: {
  message: string;
  seconds: number;
  onClose: () => void;
  /** Something to do, or a page to open. */
  action?: { label: string; run: () => void } | { label: string; href: string };
}) {
  const [held, setHeld] = useState(false);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (held) return;
    const timer = setTimeout(() => close.current(), seconds * 1000);
    return () => clearTimeout(timer);
  }, [held, seconds]);

  return (
    <div className="toast" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <span>{message}</span>
      {action && ('href' in action ? <Link className="text-btn" href={action.href}>{action.label}</Link>
        : <button type="button" className="text-btn" onClick={action.run}>{action.label}</button>)}
      <button type="button" className="toast-close" aria-label="Close" onClick={onClose}><X size={18} aria-hidden /></button>
    </div>
  );
}
