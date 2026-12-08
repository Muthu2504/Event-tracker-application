// @vitest-environment jsdom
import './setup';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EventRow } from '@/components/events/EventRow';
import { IST, makeEvent } from '../fixtures';
import { NOW } from './harness';

function setup(over: Parameters<typeof makeEvent>[0] = {}) {
  const on = { onOpen: vi.fn(), onEdit: vi.fn() };
  render(<ul><EventRow event={makeEvent(over)} userTz={IST} now={new Date(NOW)} selected={false} {...on} /></ul>);
  return on;
}

describe('EventRow', () => {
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
    expect(screen.queryByRole('link')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Add link/ }));
    expect(onEdit).toHaveBeenCalledWith('e1');
  });

  it('opens the details from the title', () => {
    const { onOpen } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Accessible Cities Designathon' }));
    expect(onOpen).toHaveBeenCalledWith('e1');
  });

  it('shows the next date and the time left in words', () => {
    setup({ registrationClose: '2027-03-14' });
    expect(screen.getByText('14')).toBeTruthy();
    expect(screen.getByLabelText('Registration closes in 2 days').textContent).toContain('2 days left');
  });

  it('shows a registered check instead of a countdown', () => {
    setup({ registrationClose: '2027-03-14', status: 'registered' });
    expect(screen.getByRole('img', { name: 'Registered' })).toBeTruthy();
    expect(screen.queryByText('2 days left')).toBeNull();
  });
});
