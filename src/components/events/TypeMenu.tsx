'use client';

import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { EVENT_TYPES, type EventType } from '@/lib/domain/types';
import { TYPE_LABEL } from './labels';

export function TypeMenu({
  value, counts, onChange,
}: {
  value: EventType | undefined;
  counts: (type: EventType | undefined) => number;
  onChange: (type: EventType | undefined) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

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
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    if (!open) return setOpen(true);
    const items = [...menu.current!.children] as HTMLElement[];
    items[(items.indexOf(document.activeElement as HTMLElement) + step + items.length) % items.length].focus();
  }

  return (
    <div className="dropdown" ref={root} onKeyDown={onKey}>
      <button ref={button} type="button" className="dropdown-button" aria-haspopup="menu" aria-expanded={open}
        onClick={() => setOpen(!open)}>
        {value ? TYPE_LABEL[value] : 'All types'}
        <ChevronDown size={16} aria-hidden />
      </button>
      {open && (
        <div ref={menu} className="dropdown-menu" role="menu" aria-label="Event type">
          {[undefined, ...EVENT_TYPES].map((type) => (
            <button key={type ?? 'all'} type="button" role="menuitemradio" aria-checked={value === type}
              onClick={() => {
                onChange(type);
                close();
              }}>
              <Check size={16} aria-hidden />
              {type ? TYPE_LABEL[type] : 'All types'}{' '}
              <span className="count">{counts(type)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
