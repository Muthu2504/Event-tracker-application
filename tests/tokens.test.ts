import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');
const normalize = (css: string) => css.replace(/\r\n/g, '\n').trim();

it('tokens.css matches the design system', () => {
  const block = read('DESIGN-SYSTEM.md').split('```css')[1].split('```')[0];
  expect(normalize(read('src/app/tokens.css'))).toBe(normalize(block));
});

const luminance = (hex: string) =>
  [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a: string, b: string) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

const themes = () =>
  read('src/app/tokens.css').split('[data-theme="dark"]').map(
    (part) => Object.fromEntries([...part.matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]])),
  );

it('uses midnight navy as the main colour', () => {
  expect(themes()[0].accent).toBe('#1F2A56');
});

it('keeps text and buttons readable in every state, in both themes', () => {
  for (const t of themes()) {
    const pairs = [
      ...['bg', 'surface', 'surface-sunken', 'hover', 'accent-subtle'].flatMap((bg) => [['text', bg], ['text-muted', bg], ['accent', bg]]),
      ...['accent', 'accent-hover', 'accent-pressed'].map((bg) => ['on-accent', bg]),
      ...['success', 'info', 'warning', 'danger'].flatMap((tone) => [[tone, `${tone}-bg`], [tone, 'surface']]),
    ];
    for (const [fg, bg] of pairs) expect(contrast(t[fg], t[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t['border-strong'], t.surface)).toBeGreaterThanOrEqual(3);
  }
});

it('sends email in the same colours', () => {
  const email = read('src/lib/server/email.ts');
  expect(email).toContain(themes()[0].accent);
  expect(email).not.toContain('#4F46E5');
});
