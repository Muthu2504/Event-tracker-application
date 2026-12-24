'use client';

import { useEffect, useRef, useState } from 'react';
import { paint } from '@/lib/art';
import type { Tone } from '@/lib/domain/journey';

/**
 * An event's picture: a drawing of its own made from its title, with the organiser's
 * image over it when there is one. An image that will not load leaves the drawing.
 */
export function Art({ title, tone, imageUrl = null, drawn = true }: {
  title: string; tone: Tone; imageUrl?: string | null;
  /** False when something else draws it, as Home does just before a card is needed. */
  drawn?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [broken, setBroken] = useState<string | null>(null);
  useEffect(() => {
    const el = canvas.current;
    if (!drawn || !el) return;
    let seen = '';
    const draw = () => {
      const size = `${el.clientWidth}x${el.clientHeight}`;
      if (size === seen) return;
      seen = size;
      paint(el, title, tone);
    };
    draw();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(draw);
    watch.observe(el);
    return () => watch.disconnect();
  }, [title, tone, drawn]);

  return (
    <span className="art" aria-hidden="true">
      <canvas ref={canvas} />
      {imageUrl && broken !== imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- pictures come from any site, so they cannot be optimised ahead of time
        <img key={imageUrl} src={imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(imageUrl)}
          // One that failed before the page woke up never fires `error`.
          ref={(img) => { if (img?.complete && img.naturalWidth === 0) setBroken(imageUrl); }} />
      )}
    </span>
  );
}
