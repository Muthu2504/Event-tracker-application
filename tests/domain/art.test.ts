import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { faceOf, kindOf, TONES } from '@/lib/art';

it('draws the same picture for the same title, and a different kind for others', () => {
  expect(kindOf('Type Jam')).toBe(kindOf('Type Jam'));
  expect(new Set(Array.from({ length: 60 }, (_, i) => kindOf(`Event ${i}`))).size).toBe(6);
});

it('gives an account the same avatar colours every time', () => {
  expect(faceOf('a@example.com')).toBe(faceOf('a@example.com'));
  expect(new Set(Array.from({ length: 40 }, (_, i) => faceOf(`${i}@example.com`))).size).toBeGreaterThan(4);
});

it('draws on the same colours the design system uses for time left', () => {
  const css = readFileSync('src/app/tokens.css', 'utf8');
  for (const [tone, [ground]] of Object.entries(TONES)) expect(css).toContain(`--tone-${tone}: ${ground}`);
});
