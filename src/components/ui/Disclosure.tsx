'use client';

import { useId, useState } from 'react';

/**
 * Our own show/hide section: a full-width button and the part it reveals.
 * The content stays on the page while hidden, so what you typed is not lost.
 */
export function Disclosure({
  title, open, onOpenChange, className = 'more-details', children,
}: {
  title: React.ReactNode;
  /** Pass to control it; leave out and it manages itself, closed to start. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  children: React.ReactNode;
}) {
  const [own, setOwn] = useState(false);
  const shown = open ?? own;
  const body = useId();
  const toggle = () => {
    setOwn(!shown);
    onOpenChange?.(!shown);
  };
  return (
    <div className={className} data-open={shown}>
      <button type="button" className={`${className}-toggle`} aria-expanded={shown} aria-controls={body} onClick={toggle}>
        {title}
      </button>
      <div id={body} className={`${className}-body`} hidden={!shown}>{children}</div>
    </div>
  );
}
