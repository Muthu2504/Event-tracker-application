import { paint } from '@/lib/art';
import type { Tone } from '@/lib/domain/journey';

/** One event as the scene needs it, from where the person is standing now. */
export interface SceneItem {
  id: string;
  title: string;
  tone: Tone;
  /** Days from now until its next date. */
  until: number;
  /** Behind the person: nothing of it is left from here. */
  over: boolean;
}
export interface SceneView {
  items: SceneItem[];
  /** The moment being looked at, in days from now. */
  at: number;
  /** Set for a long move, which fades instead of flying: the direction travelled. */
  jump?: -1 | 1;
  /** Days from now to next Monday. */
  monday: number;
  /** Text for a day this many days from now, for the lines on the floor. */
  label: (days: number) => string;
  here: string;
}

export const NARROW = 760;
/** Below this height there is no room for the scene, so Home becomes a plain page. */
export const SHORT = 560;
export const VISIBLE = 7;

const CARD_W = 360;
const CARD_H = 450;
const PER_DAY = 0.1;
/** Size falls with days left, so a card shrinks into the distance. */
const scale = (days: number) => 1 / (1 + Math.max(days, 0) * PER_DAY);

/** The width of the words beside the scene, with a gap before the first card. */
export const columnOf = (W: number) => (W <= NARROW ? W - 40 : Math.round(Math.min(500, W * 0.335)));

function geometry(W: number, H: number, leadTop: number) {
  const m = W <= NARROW;
  const left = 40 + columnOf(W) + Math.round(Math.max(48, Math.min(88, W * 0.05)));
  let horizon = H * (m ? 0.17 : 0.33);
  let floor = m ? H * 0.53 : Math.min(H * 0.83, H - 138);
  let base = m ? 0.56 : Math.min(1.12, ((H * 0.62) / CARD_H) * 0.97, W / 1370, ((W - left) * 0.5) / CARD_W);
  if (m && leadTop > 120) {
    floor = Math.min(floor, leadTop - 22);
    horizon = Math.min(horizon, floor * 0.42);
    base = Math.min(0.62, (floor - 66) / CARD_H);
  }
  return { W, H, m, left, horizon, floor, base, centre: W * 0.34, peek: m ? 0.4 : 0.56 };
}

interface Actor {
  card: HTMLElement; tag: HTMLElement; fog: HTMLElement; canvas: HTMLCanvasElement;
  days: number; x: number | null; seen: number | null; painted: string;
}

/**
 * Moves the cards. React owns what is on the page; this only places it, one frame at a time,
 * and stops asking for frames once everything has arrived.
 */
export class Scene {
  private actors = new Map<string, Actor>();
  private view: SceneView | null = null;
  private geo = geometry(1280, 720, 0);
  private at: number;
  private frame = 0;
  private last = 0;
  private idle = 0;

  constructor(private root: HTMLElement, private calm: boolean) {
    this.at = calm ? 0 : -7; // the cards arrive from a week away
  }

  resize() {
    const lead = this.root.querySelector<HTMLElement>('.lead');
    this.geo = geometry(window.innerWidth, window.innerHeight, lead?.offsetTop ?? 0);
    this.root.style.setProperty('--hz', `${(this.geo.horizon / this.geo.H) * 100}%`);
    this.actors.forEach((a) => { a.x = null; });
    this.wake();
  }

  show(view: SceneView) {
    this.view = view;
    const live = new Set(view.items.map((i) => i.id));
    for (const id of this.actors.keys()) if (!live.has(id)) this.actors.delete(id);
    const byId = (name: 'card' | 'tag') =>
      new Map([...this.root.querySelectorAll<HTMLElement>(`[data-${name}]`)].map((el) => [el.dataset[name]!, el]));
    const cards = byId('card');
    const tags = byId('tag');
    for (const item of view.items) {
      const card = cards.get(item.id);
      const tag = tags.get(item.id);
      const known = this.actors.get(item.id);
      if (!card || !tag || known?.card === card) continue;
      this.actors.set(item.id, {
        card, tag, fog: card.querySelector('.fog')!, canvas: card.querySelector('canvas')!,
        days: known?.days ?? item.until - this.at, x: null, seen: null, painted: '',
      });
    }
    if (view.jump) {
      this.at = view.at - view.jump;
      for (const item of view.items) {
        const a = this.actors.get(item.id);
        if (a) Object.assign(a, { days: item.until - view.at + (item.over ? 0 : view.jump), x: null, seen: 0 });
      }
    }
    this.wake();
    this.prepare();
  }

  stop() {
    cancelAnimationFrame(this.frame);
    window.clearTimeout(this.idle);
    this.frame = this.idle = 0;
  }

  private wake() {
    if (this.frame || !this.view) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.step);
  }

  private dress(item: SceneItem, a: Actor) {
    const look = `${item.tone} ${item.title}`;
    if (a.painted === look) return false;
    a.painted = look;
    paint(a.canvas, item.title, item.tone);
    return true;
  }

  /** Draws the next cards one by one while nothing else is happening, so a move never waits for a picture. */
  private prepare() {
    if (this.idle) return;
    const next = () => {
      this.idle = 0;
      const ahead = this.view!.items.filter((i) => !i.over).sort((p, q) => p.until - q.until).slice(0, VISIBLE * 2);
      const drew = ahead.some((item) => { const a = this.actors.get(item.id); return a ? this.dress(item, a) : false; });
      if (drew) this.idle = window.setTimeout(next, 40);
    };
    this.idle = window.setTimeout(next, 40);
  }

  private step = (now: number) => {
    this.frame = 0;
    const view = this.view!;
    const { W, H, m, left, horizon, floor, base, centre, peek } = this.geo;
    if (H < SHORT) return;
    const dt = Math.min(250, now - this.last) / 16.7;
    this.last = now;
    const ease = this.calm ? 1 : 1 - 0.905 ** dt;
    let busy = Math.abs(view.at - this.at) > 0.004;
    this.at = busy ? this.at + (view.at - this.at) * ease : view.at;

    const cast: [SceneItem, Actor][] = [];
    for (const item of view.items) {
      const a = this.actors.get(item.id);
      if (!a) continue;
      const goal = item.until - view.at;
      if (Math.abs(goal - a.days) > 0.004) { a.days += (goal - a.days) * ease; busy = true; } else a.days = goal;
      cast.push([item, a]);
    }
    cast.sort((p, q) => p[1].days - q[1].days);

    const front = cast.filter(([i]) => !i.over).slice(0, VISIBLE);
    const widths = front.map(([, a]) => CARD_W * scale(a.days) * base);
    const room = (m ? W - 14 : W - (W < 1100 ? 190 : 262)) - (m ? centre + (widths[0] ?? 0) / 2 : left + (widths[0] ?? 0));
    const overlap = Math.max(0.08, Math.min(peek, room / widths.slice(1).reduce((sum, w) => sum + w, 1)));

    let edge: number | null = null;
    let rank = 0;
    let foot = 0;
    let lastEdge = 0;
    for (const [item, a] of cast) {
      if ((item.over || rank > VISIBLE) && a.seen !== null && a.seen <= 0.02 && a.card.style.visibility === 'hidden') {
        a.x = null;
        if (item.over && a.painted) { a.canvas.width = 0; a.painted = ''; } // give the memory back
        if (!item.over) rank++;
        continue;
      }
      const s = scale(a.days);
      const S = s * base;
      const w = CARD_W * S;
      const start = m ? centre - w / 2 : left;
      let x: number;
      if (item.over) x = start - (m ? W * 0.2 : 36);
      else { x = edge === null ? start : edge + overlap * w - w; edge = x + w; }
      if (a.x === null) a.x = x;
      else if (Math.abs(x - a.x) > 0.4) { a.x += (x - a.x) * Math.min(1, ease * 1.5); busy = true; } else a.x = x;

      const want = item.over || rank >= VISIBLE ? 0 : 1;
      if (a.seen === null) a.seen = want;
      else if (Math.abs(want - a.seen) > 0.02) { a.seen += (want - a.seen) * Math.min(1, ease * (item.over ? 2.2 : 1)); busy = true; } else a.seen = want;

      const y = horizon + (floor - horizon) * s;
      const fog = Math.min(0.86, Math.max(0, (1 - s) * 1.12 - 0.1));
      a.card.style.transform = `translate(${a.x + w / 2 - CARD_W / 2}px,${y - CARD_H}px) scale(${S})`;
      a.card.style.zIndex = String(item.over ? 18 : Math.max(1, 17 - rank));
      a.card.style.opacity = String(a.seen);
      a.card.style.visibility = a.seen <= 0.02 ? 'hidden' : 'visible';
      a.fog.style.opacity = String(fog);

      if (!m) {
        const ly = y - CARD_H * S - 18 - (front.length - 1 - rank) * 21;
        const lx = a.x + w - Math.min(26, w * 0.2);
        a.tag.style.opacity = item.over || rank === 0 || rank >= VISIBLE || ly < 70 ? '0' : '1';
        a.tag.style.transform = `translate(${lx}px,${ly}px)`;
        a.tag.style.setProperty('--len', `${y - CARD_H * S - ly - 11}px`);
        a.tag.style.setProperty('--mw', `${Math.max(60, Math.round(W - 40 - lx - 72))}px`);
      }
      if (a.seen > 0.02) this.dress(item, a);
      if (!item.over) {
        if (rank < VISIBLE) { foot = y - (CARD_H / 2) * S; lastEdge = a.x + w; }
        rank++;
      }
    }

    const more = this.root.querySelector<HTMLElement>('.more');
    if (more) more.style.transform = m ? `translate(${W - 20 - more.offsetWidth}px,${floor - 70}px)` : `translate(${lastEdge + 18}px,${foot - 22}px)`;
    this.lines(view);
    this.root.dataset.ready = '';
    if (busy) this.wake();
  };

  /** The lines on the floor: where you are, then each Monday. */
  private lines(view: SceneView) {
    const { W, m, left, horizon, floor } = this.geo;
    const first = view.monday + Math.max(0, Math.ceil((this.at - view.monday) / 7)) * 7;
    let above = Infinity;
    this.root.querySelectorAll<HTMLElement>('.week').forEach((line, i) => {
      const day = i ? first + (i - 1) * 7 : this.at;
      const s = scale(day - this.at);
      const y = horizon + (floor - horizon) * s;
      const shown = day >= this.at - 0.01 && day - this.at < 28;
      line.style.cssText = `top:${y}px;width:${m ? W : W - left + 28}px;opacity:${shown ? Math.min(1, s * 1.8) : 0}`;
      const text = line.firstElementChild as HTMLElement;
      const label = i ? view.label(day) : view.here;
      if (text.textContent !== label) text.textContent = label;
      const clear = above - y > 17;
      text.style.visibility = clear && !(m && i) ? 'visible' : 'hidden';
      if (clear && shown) above = y;
    });
  }
}

/**
 * One gesture, one event. The tail of a trackpad flick is ignored so it cannot run past the next
 * one; a steady wheel, or a fresh push, moves on again after a moment.
 */
export function wheelStepper(move: (by: 1 | -1) => void) {
  let sum = 0, armed = true, seen = 0, size = 0, moved = 0;
  return (e: WheelEvent) => {
    if (e.ctrlKey) return; // zooming
    e.preventDefault();
    const t = performance.now();
    const d = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * (e.deltaMode ? 33 : 1);
    const a = Math.abs(d);
    if (t - seen > 180) { armed = t - moved > 260; sum = 0; }
    else if (!armed && t - moved > 520 && ((a >= 90 && a === size) || (a > size * 1.5 && a > 24))) { armed = true; sum = 0; }
    seen = t;
    size = a;
    if (!armed) return;
    sum += d;
    if (Math.abs(sum) < 40) return;
    armed = false;
    moved = t;
    move(sum > 0 ? 1 : -1);
    sum = 0;
  };
}

let pen: CanvasRenderingContext2D | null | undefined;
/** Width of a line of title text in pixels. */
function measure(text: string, size: number, family: string, spacing = -0.025) {
  pen ??= document.createElement('canvas').getContext('2d');
  if (!pen) return 0;
  pen.font = `600 ${size}px ${family}`;
  return pen.measureText(text).width + text.length * size * spacing;
}
export const fits = (text: string, width: number, size: number, family: string) => measure(text, size, family, 0) <= width;

/** The largest size at which the longest word fits the width and the whole title fits the lines. */
export function fitTitle(text: string, family: string, width: number, big: number, small: number, lines: number) {
  const words = text.split(/\s+/);
  for (let size = big; size > small; size -= 2) {
    let used = 1;
    let row = '';
    for (const word of words) {
      const next = row ? `${row} ${word}` : word;
      if (row && measure(next, size, family) > width) { used++; row = word; } else row = next;
    }
    if (used <= lines && words.every((word) => measure(word, size, family) <= width)) return size;
  }
  return small;
}
