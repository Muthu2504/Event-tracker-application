'use client';

import { X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';

/** How many are open, so the page stays still until the last one closes. */
let open = 0;

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/**
 * Our own modal: a dimmed backdrop and a sheet. Focus stays inside, Esc closes,
 * the page behind does not scroll, and focus returns to what opened it.
 */
export function Dialog({
  title, variant = 'modal', onClose, children, footer, aside, action,
}: {
  title: string;
  /** `ask` is one short question in the middle of the screen, answered with its own buttons. */
  variant?: 'modal' | 'ask';
  onClose: () => void;
  children: React.ReactNode;
  /** Stays at the bottom, inside the dialog, so it is never covered. */
  footer?: React.ReactNode;
  /** A small button beside the title, for the whole dialog. */
  action?: React.ReactNode;
  /** Shown beside the content on a wide screen, above it on a phone. */
  aside?: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const heading = useId();

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const dialog = ref.current!;
    open += 1;
    document.documentElement.style.overflow = 'hidden'; // the page behind must not scroll
    // Without a field to start in, start at the title rather than ringing the close button.
    (dialog.querySelector<HTMLElement>('[data-autofocus]') ?? dialog.querySelector<HTMLElement>('h2'))?.focus();
    return () => {
      open -= 1;
      if (open === 0) document.documentElement.style.overflow = '';
      opener?.focus();
    };
  }, []);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      return onClose();
    }
    if (e.key !== 'Tab') return;
    const all = [...ref.current!.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.closest('[hidden]'));
    if (all.length === 0) return;
    const first = all[0];
    const last = all[all.length - 1];
    const at = document.activeElement;
    if (e.shiftKey && (at === first || at === ref.current || at?.tagName === 'H2')) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && at === last) {
      e.preventDefault();
      first.focus();
    }
  }

  const ask = variant === 'ask';
  return (
    <div className={`scrim ${variant}`} onPointerDown={ask ? (e) => { if (e.target === e.currentTarget) onClose(); } : undefined}>
      <div ref={ref} className={`dialog ${variant}${aside ? ' with-aside' : ''}`} role={ask ? 'alertdialog' : 'dialog'} aria-modal="true"
        aria-labelledby={heading} aria-describedby={ask ? `${heading}-text` : undefined} onKeyDown={onKeyDown}>
        {aside}
        <div className="dialog-main">
          <div className="dialog-head">
            <h2 id={heading} tabIndex={-1}>{title}</h2>
            {action}
            {!ask && (
              <button type="button" className="icon-btn" onClick={onClose} aria-label="Close" data-tip="Close">
                <X size={20} aria-hidden />
              </button>
            )}
          </div>
          <div id={ask ? `${heading}-text` : undefined} className="dialog-body">{children}</div>
          {footer}
        </div>
      </div>
    </div>
  );
}
