// @vitest-environment jsdom
import './setup';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Dialog } from '@/components/ui/Dialog';

const page = () => document.documentElement.style.overflow;

describe('dialog and the page behind it', () => {
  it('stops the page scrolling while it is open, and lets it go after', () => {
    const { unmount } = render(<Dialog title="One" onClose={() => {}}>x</Dialog>);
    expect(page()).toBe('hidden');
    unmount();
    expect(page()).toBe('');
  });

  it('keeps the page still until the last of two dialogs closes', () => {
    const first = render(<Dialog title="One" onClose={() => {}}>x</Dialog>);
    const second = render(<Dialog title="Two" onClose={() => {}}>y</Dialog>);
    first.unmount();
    expect(page()).toBe('hidden');
    second.unmount();
    expect(page()).toBe('');
  });

  it('puts its buttons in a bar that stays at the bottom, outside what scrolls', () => {
    render(<Dialog title="One" onClose={() => {}} footer={<div className="dialog-foot">bar</div>}>x</Dialog>);
    const dialog = screen.getByRole('dialog');
    expect([...dialog.querySelector('.dialog-main')!.children].map((c) => c.className)).toEqual(['dialog-head', 'dialog-body', 'dialog-foot']);
  });

  it('asks one question in the middle, answered with its own buttons or by leaving', () => {
    const onClose = vi.fn();
    render(<Dialog title="Sure?" variant="ask" onClose={onClose}>It cannot be undone.</Dialog>);
    const ask = screen.getByRole('alertdialog', { name: 'Sure?' });
    expect(document.getElementById(ask.getAttribute('aria-describedby')!)!.textContent).toBe('It cannot be undone.');
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
    fireEvent.pointerDown(ask);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.pointerDown(ask.parentElement!);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('closes on Escape and hands focus back to what opened it', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const onClose = vi.fn();
    const { unmount } = render(<Dialog title="One" onClose={onClose}>x</Dialog>);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
    unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });

  it('keeps Tab inside, wrapping from the last control to the first', () => {
    render(<Dialog title="One" onClose={() => {}}><input aria-label="a" /><input aria-label="b" /></Dialog>);
    const last = screen.getByLabelText('b');
    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }));
  });

  it('is a labelled modal dialog of our own, not the browser one', () => {
    render(<Dialog title="One" onClose={() => {}}>x</Dialog>);
    const dialog = screen.getByRole('dialog', { name: 'One' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.tagName).toBe('DIV');
  });
});
