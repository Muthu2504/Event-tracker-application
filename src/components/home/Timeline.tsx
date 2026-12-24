'use client';

import { useEffect, useMemo, useRef } from 'react';
import { DateTime } from 'luxon';
import { dayText, type Tone } from '@/lib/domain/journey';
import { NARROW } from './scene';

/** The ruler at the foot of Home: every date ahead on one line, and where you are on it. */
export function Timeline({ marks, cur, width, here, text, now, userTz, go, children }: {
  marks: { days: number; tone: Tone }[];
  cur: number;
  /** The window's width; 0 until it is known. */
  width: number;
  /** The date in the bubble, or "Today". */
  here: string;
  /** What the slider says to a screen reader. */
  text: string;
  now: Date;
  userTz: string;
  go: (to: number, quiet?: boolean) => void;
  children: React.ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const phone = width <= NARROW;
  const inner = Math.max(1, width - (phone ? 40 : 80));
  const span = Math.max(34, Math.min(120, Math.max(0, ...marks.map((m) => m.days)) + 3));
  const perDay = inner / span;

  const ticks = useMemo(() => {
    if (!width) return [];
    const every = Math.ceil(74 / (perDay * 7));
    const today = DateTime.fromJSDate(now, { zone: userTz }).startOf('day');
    const list: { day: number; monday: boolean; label: string; end: boolean }[] = [];
    let mondays = 0;
    for (let day = 0; day <= span; day++) {
      const date = today.plus({ days: day });
      const monday = date.weekday === 1;
      if (!monday && perDay < 8) continue;
      const end = (span - day) * perDay < 50;
      const labelled = monday && mondays++ % every === 0 && !(end && phone);
      list.push({ day, monday, end, label: labelled ? dayText(date.plus({ hours: 12 }).toJSDate(), userTz, now).replace(/^\S+ /, '') : '' });
    }
    return list;
  }, [width, perDay, span, phone, now, userTz]);

  // Dates that share a day are stacked, three at most.
  const stacks = new Map<number, Tone[]>();
  for (const m of marks) if (m.days <= span) stacks.set(m.days, [...(stacks.get(m.days) ?? []), m.tone]);

  // The bubble stays on the page, and a date it would cover steps aside.
  useEffect(() => {
    const el = root.current;
    if (!el || !width) return;
    const bubble = el.querySelector<HTMLElement>('.now span')!;
    const total = el.clientWidth;
    const x = (cur ? Math.min(1, marks[cur].days / span) : 0) * total;
    const left = Math.max(0, Math.min(total - bubble.offsetWidth, x - bubble.offsetWidth / 2));
    bubble.style.setProperty('--sh', `${left - x}px`);
    el.querySelectorAll<HTMLElement>('.tick b').forEach((b) => {
      const at = (Number(b.dataset.day) / span) * total;
      const middle = 'end' in b.dataset ? at - b.offsetWidth / 2 : at;
      b.style.opacity = middle + b.offsetWidth / 2 + 10 > left && middle - b.offsetWidth / 2 - 10 < left + bubble.offsetWidth ? '0' : '1';
    });
  });

  const nearest = (clientX: number) => {
    const box = root.current!.getBoundingClientRect();
    const day = ((clientX - box.left) / box.width) * span;
    let best = 0;
    let gap = Infinity;
    marks.forEach((m, i) => {
      const d = Math.abs((i ? m.days : Math.max(0, Math.min(day, m.days))) - day);
      if (d < gap - 1e-3) { gap = d; best = i; }
    });
    go(best, true);
  };

  return (
    <div className="time" ref={root}
      onPointerDown={(e) => {
        if ((e.target as Element).closest('button')) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        dragging.current = true;
        e.currentTarget.dataset.drag = '';
        nearest(e.clientX);
        e.currentTarget.querySelector('input')?.focus({ preventScroll: true });
      }}
      onPointerMove={(e) => { if (dragging.current) nearest(e.clientX); }}
      onPointerUp={(e) => { dragging.current = false; delete e.currentTarget.dataset.drag; }}
      onPointerCancel={(e) => { dragging.current = false; delete e.currentTarget.dataset.drag; }}>
      <div className="line" aria-hidden="true">
        {ticks.map((t) => (
          <span key={t.day} className={`tick${t.monday ? ' m' : ''}`} style={{ left: `${(t.day / span) * 100}%` }}>
            {t.label && <b data-day={t.day} {...(t.end ? { 'data-end': '' } : {})}>{t.label}</b>}
          </span>
        ))}
        {width > 0 && [...stacks].flatMap(([day, tones]) => tones.slice(0, 3).map((tone, i) => {
          const many = Math.min(3, tones.length);
          return (
            <span key={`${day}-${i}`} className="mark" data-tone={tone} style={{
              left: `${(day / span) * 100}%`, width: Math.max(4, Math.min(12, perDay * 0.72)),
              ...(many > 1 ? { height: many > 2 ? 5 : 8, bottom: (phone ? 20 : 26) + i * (many > 2 ? 7 : 10), borderRadius: 2 } : {}),
            }} />
          );
        }))}
      </div>
      <input type="range" min={0} max={Math.max(0, marks.length - 1)} step={1} value={cur} aria-label="Look through your events"
        aria-valuetext={text} onChange={(e) => go(Number(e.target.value), true)} />
      <div className="now" aria-hidden="true" style={{ left: `${cur ? Math.min(1, marks[cur].days / span) * 100 : 0}%` }}><span>{here}</span></div>
      {children}
    </div>
  );
}
