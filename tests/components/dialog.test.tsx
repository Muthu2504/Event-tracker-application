// @vitest-environment jsdom
import './setup';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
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

  it('puts its buttons in a bar that stays at the bottom of the panel', () => {
    render(<Dialog title="One" variant="panel" onClose={() => {}} footer={<div className="dialog-foot">bar</div>}>x</Dialog>);
    const dialog = document.querySelector('dialog')!;
    expect([...dialog.children].map((c) => c.className)).toEqual(['dialog-head', 'dialog-body', 'dialog-foot']);
  });
});
