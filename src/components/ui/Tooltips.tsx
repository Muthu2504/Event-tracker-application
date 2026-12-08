'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const DELAY = 400;
const GAP = 8;

/**
 * One small label for any element with data-tip, drawn by us rather than the
 * browser. Hover waits a moment; the keyboard gets it at once; touch never does.
 */
export function Tooltips() {
  const [tip, setTip] = useState<HTMLElement | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let current: HTMLElement | null = null;
    let timer: ReturnType<typeof setTimeout>;
    let keyboard = false;
    const dismiss = () => {
      clearTimeout(timer);
      setTip(null);
    };
    const leave = () => {
      current = null;
      dismiss();
    };
    const target = (e: Event) => (e.target as Element).closest?.<HTMLElement>('[data-tip]') ?? null;
    const show = (next: HTMLElement | null, wait: number) => {
      if (next === current) return;
      leave();
      current = next;
      if (!next) return;
      if (wait) timer = setTimeout(() => setTip(next), wait);
      else setTip(next);
    };

    const over = (e: Event) => {
      if ((e as PointerEvent).pointerType !== 'touch') show(target(e), DELAY);
    };
    const focus = (e: Event) => {
      if (keyboard) show(target(e), 0);
    };
    // A click answers the question; stay hidden until the pointer moves elsewhere.
    const press = () => {
      keyboard = false;
      dismiss();
    };
    const key = (e: KeyboardEvent) => {
      keyboard = true;
      if (e.key === 'Escape') dismiss();
    };

    const listeners: [string, (e: never) => void][] = [
      ['pointerover', over], ['pointerdown', press], ['focusin', focus], ['focusout', leave], ['keydown', key], ['scroll', leave],
    ];
    for (const [type, run] of listeners) document.addEventListener(type, run as EventListener, true);
    return () => {
      clearTimeout(timer);
      for (const [type, run] of listeners) document.removeEventListener(type, run as EventListener, true);
    };
  }, []);

  // Above its element, or below when there is no room. A popover, so it also shows over dialogs.
  useLayoutEffect(() => {
    const label = box.current;
    if (!tip || !label) return;
    label.showPopover?.();
    const at = tip.getBoundingClientRect();
    const above = at.top - label.offsetHeight - GAP;
    const middle = at.left + at.width / 2 - label.offsetWidth / 2;
    label.style.top = `${above >= 4 ? above : at.bottom + GAP}px`;
    label.style.left = `${Math.max(4, Math.min(middle, window.innerWidth - label.offsetWidth - 4))}px`;
  }, [tip]);

  if (!tip?.isConnected) return null;
  return <div key={tip.dataset.tip} ref={box} role="tooltip" popover="manual" className="tooltip">{tip.dataset.tip}</div>;
}
