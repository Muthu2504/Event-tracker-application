// @vitest-environment jsdom
import './setup';
import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Art } from '@/components/events/Art';

describe('the picture on an event', () => {
  it('shows the picture, quietly: no alt text, no referrer, lazy', () => {
    const { container } = render(<Art title="Poster Jam" tone="soon" imageUrl="https://cdn.example.com/cover.png" />);
    const img = container.querySelector('img')!;
    expect(img.getAttribute('src')).toBe('https://cdn.example.com/cover.png');
    expect(img.getAttribute('alt')).toBe('');
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('referrerpolicy')).toBe('no-referrer');
  });

  it('shows a drawing of its own when there is no picture', () => {
    const { container } = render(<Art title="Poster Jam" tone="soon" imageUrl={null} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('canvas')).toBeTruthy();
  });

  it('falls back to the drawing when the picture cannot load', () => {
    const { container } = render(<Art title="Poster Jam" tone="soon" imageUrl="https://cdn.example.com/gone.png" />);
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('canvas')).toBeTruthy();
  });

  it('falls back on arrival when it failed before the page woke up, since no error event will come', () => {
    const complete = vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
    const width = vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(0);
    const { container } = render(<Art title="Poster Jam" tone="soon" imageUrl="https://cdn.example.com/gone.png" />);
    expect(container.querySelector('img')).toBeNull();
    complete.mockRestore();
    width.mockRestore();
  });

  it('keeps a picture that loaded fine', () => {
    const complete = vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
    const width = vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(400);
    const { container } = render(<Art title="Poster Jam" tone="soon" imageUrl="https://cdn.example.com/ok.png" />);
    expect(container.querySelector('img')).toBeTruthy();
    complete.mockRestore();
    width.mockRestore();
  });
});
