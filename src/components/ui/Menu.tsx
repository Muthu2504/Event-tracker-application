'use client';

import Link from 'next/link';
import { createContext, useContext, useEffect, useRef, useState } from 'react';

const Close = createContext<() => void>(() => {});

/**
 * Our own popup menu: a button that opens a list of actions.
 * Arrows, Home and End move, Esc closes and returns to the button, a click outside closes.
 */
export function Menu({
  label, trigger, className, style, tip, current, align = 'end', children,
}: {
  /** Names the button and the list. */
  label: string;
  /** What the button shows. */
  trigger: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  tip?: string;
  /** The page it leads to is open. */
  current?: boolean;
  align?: 'start' | 'end';
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const items = () => [...(list.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    items()[0]?.focus();
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  function onKey(e: React.KeyboardEvent) {
    if (!open) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      return close();
    }
    if (e.key === 'Tab') return setOpen(false);
    const all = items();
    const at = all.indexOf(document.activeElement as HTMLElement);
    const next = e.key === 'ArrowDown' ? at + 1 : e.key === 'ArrowUp' ? at - 1
      : e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    all[(next + all.length) % all.length]?.focus();
  }

  return (
    <div className="pop" ref={root} onKeyDown={onKey}>
      <button ref={button} type="button" className={className} style={style} aria-haspopup="menu" aria-expanded={open} aria-current={current ? 'page' : undefined}
        aria-label={label} data-tip={tip} onClick={() => setOpen(!open)}>
        {trigger}
      </button>
      {open && (
        <div ref={list} className={`pop-menu ${align}`} role="menu" aria-label={label}>
          <Close.Provider value={close}>{children}</Close.Provider>
        </div>
      )}
    </div>
  );
}

/** One action. The menu closes first, then the action runs. */
export function MenuItem({ onSelect, danger, label, children }: {
  onSelect: () => void; danger?: boolean; label?: string; children: React.ReactNode;
}) {
  const close = useContext(Close);
  return (
    <button type="button" role="menuitem" tabIndex={-1} aria-label={label} className={danger ? 'danger' : undefined}
      onClick={() => { close(); onSelect(); }}>{children}</button>
  );
}

/** One place to go. */
export function MenuLink({ href, external, children }: { href: string; external?: boolean; children: React.ReactNode }) {
  const close = useContext(Close);
  if (external) return <a href={href} target="_blank" rel="noopener noreferrer" role="menuitem" tabIndex={-1} onClick={close}>{children}</a>;
  return <Link href={href} role="menuitem" tabIndex={-1} onClick={close}>{children}</Link>;
}

/** A line of quiet text at the top of a group. */
export function MenuLabel({ children }: { children: React.ReactNode }) {
  return <div className="pop-label" role="presentation">{children}</div>;
}

export function MenuDivider() {
  return <div className="pop-divider" role="separator" />;
}
