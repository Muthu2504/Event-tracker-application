import type { Tone } from './domain/journey';

/** [ground, line, accent] for each colour of time. The grounds are the --tone-* tokens. */
export const TONES: Record<Tone, [ground: string, line: string, accent: string]> = {
  now: ['#FF9579', '#FFF3EC', '#9E2C3A'],
  soon: ['#FFCB6B', '#FFF9E8', '#C75B22'],
  later: ['#A8D1F0', '#F4FAFF', '#2C68B0'],
  set: ['#9FDBBF', '#F1FFF8', '#1E7A5C'],
};

/** Repeatable numbers from a piece of text, so the same text always gives the same picture. */
export function seeded(text: string): () => number {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), h | 1);
    h ^= h + Math.imul(h ^ (h >>> 7), h | 61);
    return ((h ^ (h >>> 14)) >>> 0) / 4294967296;
  };
}

const KINDS = ['rings', 'ribbon', 'dots', 'strata', 'arcs', 'field'] as const;
export type ArtKind = (typeof KINDS)[number];
export const kindOf = (title: string): ArtKind => KINDS[Math.floor(seeded(`kind ${title}`)() * KINDS.length)];

/** These pairs stay away from the coral, gold, blue and green that mean "time left". */
const FACES = [
  ['#D9B8FF', '#FFB3D1'], ['#FFB8E0', '#C3B5FF'], ['#B9B4FF', '#9BE3E8'], ['#F3B0F0', '#FFC9B0'],
  ['#C9A9F5', '#A9C4FF'], ['#FFC2D4', '#E3B4FF'], ['#9FE0E6', '#D3BBFF'], ['#E0A8E8', '#B5B0FF'],
];
/** An account's own colours, the same on every visit. */
export const faceOf = (email: string) => `linear-gradient(135deg, ${FACES[Math.floor(seeded(email)() * FACES.length)].join(', ')})`;

const TAU = Math.PI * 2;

/** Draws an event's picture to fill the canvas. Does nothing where there is no canvas support. */
export function paint(canvas: HTMLCanvasElement, title: string, tone: Tone) {
  const g = canvas.getContext('2d');
  if (!g) return;
  const w = canvas.clientWidth || 360;
  const h = canvas.clientHeight || 260;
  const z = Math.min(2, (window.devicePixelRatio || 1) * 1.25);
  canvas.width = w * z;
  canvas.height = h * z;
  g.scale(z, z);
  const R = seeded(title);
  const [ground, line, accent] = TONES[tone];
  const u = Math.max(w, h, 210);
  g.fillStyle = ground;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = line;
  g.fillStyle = line;
  g.lineCap = 'round';
  DRAW[kindOf(title)](g, { w, h, u, R, ground, line, accent });
}

interface Sheet { w: number; h: number; u: number; R: () => number; ground: string; line: string; accent: string }

const DRAW: Record<ArtKind, (g: CanvasRenderingContext2D, s: Sheet) => void> = {
  rings(g, { w, h, u, R, accent }) {
    const a = [w * (0.26 + R() * 0.1), h * 0.62];
    const b = [w * (0.7 + R() * 0.08), h * 0.5];
    g.lineWidth = Math.max(1.6, u * 0.0062);
    g.fillStyle = accent;
    g.beginPath(); g.arc(b[0], b[1], u * 0.2, 0, TAU); g.fill();
    g.globalAlpha = 0.95;
    for (const p of [a, b]) for (let i = 1; i < 46; i++) { g.beginPath(); g.arc(p[0], p[1], i * u * 0.0235, 0, TAU); g.stroke(); }
  },
  ribbon(g, { w, h, u, R, line, accent }) {
    const n = 74, f = 1.1 + R() * 0.5, q = R() * 3;
    for (let i = 0; i < n; i++) {
      const k = i / n;
      g.strokeStyle = k > 0.72 ? accent : line;
      g.lineWidth = u * 0.0036;
      g.beginPath();
      for (let j = 0; j <= 80; j++) {
        const x = j / 80;
        const y = 0.5 + Math.sin(x * TAU * f * 0.6 + q + k * 2.4) * 0.3 * (1 - k * 0.35) + (k - 0.5) * 0.34 * Math.cos(x * 3 + q);
        if (j) g.lineTo(x * w * 1.04 - w * 0.02, y * h); else g.moveTo(-w * 0.02, y * h);
      }
      g.stroke();
    }
  },
  dots(g, { w, h, u, R, line, accent }) {
    const s = u * 0.034, x0 = w * (0.35 + R() * 0.3), y0 = h * 0.55;
    for (let y = s / 2, o = 0; y < h + s; y += s * 0.87, o ^= 1) {
      for (let x = (o * s) / 2; x < w + s; x += s) {
        const d = Math.hypot(x - x0, y - y0) / u, v = 0.5 + 0.5 * Math.cos(d * 24 - 1);
        g.fillStyle = d < 0.17 ? accent : line;
        g.beginPath(); g.arc(x, y, s * (0.07 + 0.41 * v * Math.max(0.12, 1 - d * 1.1)), 0, TAU); g.fill();
      }
    }
  },
  strata(g, { w, h, u, R, ground, line, accent }) {
    const n = 9, q = R() * 9;
    const wave = (x: number, i: number) => Math.sin(x * 5 + q + i * 0.55) * h * 0.07 + Math.sin(x * 11 + q * 2 - i) * h * 0.025;
    for (let i = 0; i < n; i++) {
      const y0 = h * (0.1 + (i / n) * 0.95);
      g.fillStyle = [line, ground, accent, ground][i % 4];
      g.beginPath(); g.moveTo(0, h);
      for (let j = 0; j <= 60; j++) g.lineTo((j / 60) * w, y0 + wave(j / 60, i));
      g.lineTo(w, h); g.fill();
      if (i % 2 === 0) continue;
      g.strokeStyle = line;
      g.lineWidth = u * 0.0028;
      for (let m = 1; m < 7; m++) {
        g.beginPath();
        for (let j = 0; j <= 60; j++) g.lineTo((j / 60) * w, y0 + m * h * 0.015 + wave(j / 60, i));
        g.stroke();
      }
    }
  },
  arcs(g, { w, h, R, ground, line, accent }) {
    const s = w / (w > h * 1.4 ? 8 : 4);
    for (let y = 0; y < h; y += s) {
      for (let x = 0; x < w - 1; x += s) {
        const c = Math.floor(R() * 4), cx = x + (c % 2) * s, cy = y + (c > 1 ? s : 0);
        g.save();
        g.beginPath(); g.rect(x, y, s + 0.5, s + 0.5); g.clip();
        const filled = R() > 0.72;
        if (filled) { g.fillStyle = R() > 0.4 ? line : accent; g.fillRect(x, y, s + 1, s + 1); }
        g.strokeStyle = filled ? ground : line;
        g.lineWidth = s * 0.062;
        for (let i = 1; i < 8; i++) { g.beginPath(); g.arc(cx, cy, (i * s) / 7.5, 0, TAU); g.stroke(); }
        g.restore();
      }
    }
  },
  field(g, { w, h, u, R, ground, line, accent }) {
    const n = Math.round((h / u) * 46), q = R() * 8, x0 = 0.3 + R() * 0.4;
    g.lineWidth = u * 0.0042;
    for (let i = 0; i < n; i++) {
      const y = (i + 1) / n;
      g.beginPath();
      for (let j = 0; j <= 120; j++) {
        const x = j / 120;
        const b = Math.exp(-(((x - x0) / 0.2) ** 2) - ((y - 0.62) / 0.34) ** 2);
        const b2 = Math.exp(-(((x - x0 - 0.34) / 0.1) ** 2) - ((y - 0.8) / 0.2) ** 2);
        const Y = (y + 0.06) * h - (b * 0.36 + b2 * 0.2) * h * (0.86 + 0.14 * Math.sin(x * 26 + i * 0.6 + q));
        if (j) g.lineTo(x * w, Y); else g.moveTo(0, Y);
      }
      g.lineTo(w, h + 9); g.lineTo(0, h + 9);
      g.fillStyle = ground; g.fill();
      g.strokeStyle = i % 9 === 4 ? accent : line; g.stroke();
    }
  },
};
