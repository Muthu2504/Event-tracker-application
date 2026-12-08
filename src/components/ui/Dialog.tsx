'use client';

import { X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';

/** Native modal dialog: focus is trapped, Esc closes and focus returns to the opener. */
export function Dialog({
  title, variant = 'modal', onClose, children, footer,
}: {
  title: string;
  variant?: 'modal' | 'panel';
  onClose: () => void;
  children: React.ReactNode;
  /** Stays at the bottom, inside the dialog, so it is never covered. */
  footer?: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    // Without a field to start in, start at the title rather than ringing the close button.
    (dialog.querySelector<HTMLElement>('[data-autofocus]') ?? dialog.querySelector<HTMLElement>('h2'))?.focus();
    return () => {
      dialog.close();
      opener?.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={`dialog ${variant}`}
      aria-labelledby={heading}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        }
      }}
    >
      <div className="dialog-head">
        <h2 id={heading} className="h2 wrap-anywhere" tabIndex={-1}>{title}</h2>
        <button type="button" className="btn ghost icon" onClick={onClose} aria-label="Close" data-tip="Close">
          <X size={20} aria-hidden />
        </button>
      </div>
      <div className="dialog-body">{children}</div>
      {footer}
    </dialog>
  );
}
