import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');
const normalize = (css: string) => css.replace(/\r\n/g, '\n').trim();

it('tokens.css matches the design system', () => {
  const block = read('DESIGN-SYSTEM.md').split('```css')[1].split('```')[0];
  expect(normalize(read('src/app/tokens.css'))).toBe(normalize(block));
});
