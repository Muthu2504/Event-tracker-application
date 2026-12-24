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

it('has one main button colour: navy in light, cream in dark', () => {
  expect(themes()[0].accent).toBe('#17233F');
  expect(themes()[1].accent).toBe('#FFEBD3');
});

it('keeps text and buttons readable in every state, in both themes', () => {
  const light = themes()[0];
  for (const t of [light, { ...light, ...themes()[1] }]) {
    const pages = ['bg', 'surface', 'surface-sunken', 'raised', 'sky', 'haze', 'floor'];
    const pairs = [
      ...pages.flatMap((bg) => [['text', bg], ['text-muted', bg]]),
      ...['bg', 'raised', 'haze', 'floor'].map((bg) => ['urgent', bg]),
      ...['bg', 'haze', 'floor'].map((bg) => ['success', bg]),
      ['placeholder', 'bg'], ['placeholder', 'raised'],
      ...['accent', 'accent-hover'].map((bg) => ['on-accent', bg]),
      ...['danger', 'danger-hover'].map((bg) => ['on-danger', bg]),
      ['danger', 'danger-bg'], ['text', 'danger-bg'], ['text', 'success-bg'], ['on-success', 'success'], ['bg', 'text'],
      ...['now', 'soon', 'later', 'set'].map((tone) => ['tone-text', `tone-${tone}`]),
    ];
    for (const [fg, bg] of pairs) expect(contrast(t[fg], t[bg]), `${fg} ${t[fg]} on ${bg} ${t[bg]}`).toBeGreaterThanOrEqual(4.5);
    // The edge of a button or a field, against every place it stands.
    for (const bg of ['bg', 'raised', 'haze', 'floor']) expect(contrast(t['border-strong'], t[bg]), `edge on ${bg}`).toBeGreaterThanOrEqual(3);
  }
});

it('sends email in the same colours', () => {
  const email = read('src/lib/server/email.ts');
  expect(email).toContain(themes()[0].accent);
  expect(email).not.toContain('#5B46E5');
});

it('uses no colour, size or class that is not there', () => {
  const css = ['tokens', 'globals', 'daylight'].map((f) => read(`src/app/${f}.css`)).join('\n');
  const layout = read('src/app/layout.tsx');
  const setInCode = ['--hz', '--sh', '--len', '--mw'];
  for (const [, name] of css.matchAll(/var\((--[\w-]+)/g)) {
    expect(css.includes(`${name}:`) || layout.includes(name) || setInCode.includes(name), name).toBe(true);
  }
});

it('has balanced braces in every stylesheet', () => {
  for (const file of ['src/app/globals.css', 'src/app/daylight.css', 'src/app/tokens.css']) {
    const css = read(file).replace(/\/\*[\s\S]*?\*\//g, '');
    expect([file, css.split('{').length - css.split('}').length]).toEqual([file, 0]);
  }
});
