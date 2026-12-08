// @vitest-environment jsdom
import './setup';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EventCard } from '@/components/events/EventCard';
import { IST, makeEvent } from '../fixtures';
import { NOW } from './harness';

function setup(over: Parameters<typeof makeEvent>[0] = {}) {
  const on = { onOpen: vi.fn(), onEdit: vi.fn(), onStatus: vi.fn(), onDelete: vi.fn() };
  const view = render(<EventCard event={makeEvent(over)} userTz={IST} now={new Date(NOW)} {...on} />);
  return { ...on, view };
}

describe('EventCard', () => {
  it('opens the official page in a new tab without opening the details', () => {
    const { onOpen } = setup({ sourceUrl: 'https://a.com/e' });
    const link = screen.getByRole('link', { name: /Official page/ });
    expect(link.getAttribute('href')).toBe('https://a.com/e');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    fireEvent.click(link);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('offers to add a link when there is none', () => {
    const { onEdit } = setup();
    expect(screen.queryByRole('link', { name: /Official page/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Add link/ }));
    expect(onEdit).toHaveBeenCalledWith('e1');
  });

  it('opens the details from the title', () => {
    const { onOpen } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Accessible Cities Designathon' }));
    expect(onOpen).toHaveBeenCalledWith('e1');
  });

  it('falls back to the type gradient when the image breaks', () => {
    const { view } = setup({ imageUrl: 'https://a.com/broken.png' });
    fireEvent.error(view.container.querySelector('img')!);
    expect(view.container.querySelector('img')).toBeNull();
    expect(view.container.querySelector('.cover-fallback')).not.toBeNull();
  });

  it('announces the deadline in words with an icon', () => {
    setup({ registrationClose: '2027-03-14' });
    const chip = screen.getByLabelText('Registration closes in 2 days');
    expect(chip.textContent).toContain('2 days left');
    expect(chip.querySelector('svg')).not.toBeNull();
  });

  it('reports a status change', () => {
    const { onStatus } = setup();
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'registered' } });
    expect(onStatus).toHaveBeenCalledWith('e1', 'registered');
  });
});
