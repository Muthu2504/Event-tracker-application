// @vitest-environment jsdom
import './setup';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Tooltips } from '@/components/ui/Tooltips';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const setup = () => {
  render(<><button type="button" data-tip="Close"><span>x</span></button><p>elsewhere</p><Tooltips /></>);
  return screen.getByRole('button');
};
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const tip = () => screen.queryByRole('tooltip', { hidden: true }) // jsdom cannot open popovers;

describe('Tooltips', () => {
  it('appears after a short pause on hover, and leaves with the pointer', () => {
    const button = setup();
    fireEvent.pointerOver(button);
    expect(tip()).toBeNull();
    wait(400);
    expect(tip()!.textContent).toBe('Close');
    fireEvent.pointerOver(screen.getByText('x')); // still the same button
    expect(tip()).not.toBeNull();
    fireEvent.pointerOver(screen.getByText('elsewhere'));
    expect(tip()).toBeNull();
  });

  it('shows at once for the keyboard, not for a click, and Esc hides it', () => {
    const button = setup();
    fireEvent.pointerDown(button);
    fireEvent.focusIn(button);
    expect(tip()).toBeNull();
    fireEvent.keyDown(document.body, { key: 'Tab' });
    fireEvent.focusIn(button);
    expect(tip()!.textContent).toBe('Close');
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(tip()).toBeNull();
  });

  it('stays away on touch', () => {
    const button = setup();
    const touch = new Event('pointerover', { bubbles: true });
    Object.defineProperty(touch, 'pointerType', { value: 'touch' });
    fireEvent(button, touch);
    wait(400);
    expect(tip()).toBeNull();
  });
});
