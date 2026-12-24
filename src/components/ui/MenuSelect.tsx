'use client';

import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export interface Option {
  value: string;
  text: string;
  count?: number;
}

/** Our own pick-one menu: arrows move, Esc closes and returns focus. */
export function MenuSelect({
  menuLabel, buttonLabel, value, options, onChange, block, disabled, children,
}: {
  menuLabel: string;
  /** For the button, when its visible text alone does not say what it changes. */
  buttonLabel?: string;
  value: string;
  options: () => Option[];
  onChange: (value: string) => void;
  /** Fill the width, like a form field, and scroll a long list. */
  block?: boolean;
  disabled?: boolean;
  /** What the button shows. */
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const typed = useRef('');
  const typedAt = useRef(0);

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  function onKey(e: React.KeyboardEvent) {
    if (e.key === 'Escape' && open) {
      e.preventDefault();
      return close();
    }
    // Typing letters jumps to the first match, which a long list such as time zones needs.
    if (open && e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      typed.current = (e.timeStamp - typedAt.current > 700 ? '' : typed.current) + e.key.toLowerCase();
      typedAt.current = e.timeStamp;
      const items = [...menu.current!.children] as HTMLElement[];
      items.find((item) => item.textContent!.trim().toLowerCase().startsWith(typed.current))?.focus();
      return;
    }
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    if (!open) return setOpen(true);
    const items = [...menu.current!.children] as HTMLElement[];
    items[(items.indexOf(document.activeElement as HTMLElement) + step + items.length) % items.length].focus();
  }

  return (
    <div className={`dropdown${block ? ' block' : ''}`} ref={root} onKeyDown={onKey}>
      <button ref={button} type="button" className="dropdown-button" disabled={disabled} aria-haspopup="menu" aria-expanded={open}
        aria-label={buttonLabel} onClick={() => setOpen(!open)}>
        {children}
        <ChevronDown size={20} aria-hidden />
      </button>
      {open && (
        <div ref={menu} className="dropdown-menu" role="menu" aria-label={menuLabel}>
          {options().map((option) => (
            <button key={option.value} type="button" role="menuitemradio" aria-checked={value === option.value}
              onClick={() => {
                onChange(option.value);
                close();
              }}>
              <span className="pop-text">{option.text}{' '}
                {option.count !== undefined && <span className="count">{option.count}</span>}</span>
              <Check size={18} aria-hidden />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
