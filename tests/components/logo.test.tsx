// @vitest-environment jsdom
import './setup';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Logo } from '@/components/Logo';

describe('Logo', () => {
  it('is read as the name once, with the mark as decoration', () => {
    render(<a href="/"><Logo /></a>);
    expect(screen.getByRole('link', { name: 'Pinned' })).toBeTruthy();
    expect(document.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('is one tilted ticket with a tick on the tile', () => {
    render(<Logo />);
    expect([...document.querySelector('svg')!.children].map((c) => c.tagName)).toEqual(['rect', 'g']);
    expect(document.querySelector('svg g')!.getAttribute('transform')).toBe('rotate(-14 16 16)');
  });

  it('gives the browser tab the same mark, reachable before sign-in', () => {
    render(<Logo />);
    const icon = readFileSync('src/app/icon.svg', 'utf8');
    for (const path of document.querySelectorAll('svg path')) expect(icon).toContain(path.getAttribute('d'));
    const matcher = readFileSync('src/proxy.ts', 'utf8').match(/matcher: \['(.+)'\]/)![1];
    expect(new RegExp(`^${matcher}$`).test('/icon.svg')).toBe(false);
    expect(new RegExp(`^${matcher}$`).test('/calendar')).toBe(true);
  });
});
