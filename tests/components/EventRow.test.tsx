// @vitest-environment jsdom
import './setup';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EventRow } from '@/components/events/EventRow';
import { IST, makeEvent } from '../fixtures';
import { NOW } from './harness';

function setup(over: Parameters<typeof makeEvent>[0] = {}) {
  const on = { onOpen: vi.fn() };
  render(<ul><EventRow event={makeEvent(over)} userTz={IST} now={new Date(NOW)} selected={false} {...on} /></ul>);
  return on;
}

describe('EventRow', () => {
  it('has one action only: opening the details, where the official page lives', () => {
    setup({ sourceUrl: 'https://a.com/e' });
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('offers nothing extra when there is no link yet', () => {
    setup();
    expect(screen.queryByRole('button', { name: /Add link/ })).toBeNull();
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

  it('says Registered in words instead of a countdown, with no badge or icon', () => {
    setup({ registrationClose: '2027-03-14', status: 'registered' });
    const word = screen.getByText('Registered');
    expect(word.className).toBe('due status-registered');
    expect(word.querySelector('svg')).toBeNull();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByText('2 days left')).toBeNull();
  });
});
