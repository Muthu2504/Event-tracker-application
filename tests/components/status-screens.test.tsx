// @vitest-environment jsdom
import './setup';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import NotFound from '@/app/not-found';
import AppError from '@/app/(app)/error';
import GlobalError from '@/app/global-error';
import { OfflineNotice } from '@/components/OfflineNotice';
import { StatusScreen } from '@/components/StatusScreen';
import { Link2Off } from 'lucide-react';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('StatusScreen', () => {
  it('gives a heading, one plain sentence and one way forward', () => {
    render(<StatusScreen icon={Link2Off} title="This link has expired." action={{ label: 'Open Pinned', href: '/' }}>Ask for a new one.</StatusScreen>);
    expect(screen.getByRole('heading', { name: 'This link has expired.' })).toBeTruthy();
    expect(screen.getByText('Ask for a new one.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open Pinned' }).getAttribute('href')).toBe('/');
  });

  it('announces itself only when something went wrong', () => {
    render(<StatusScreen icon={Link2Off} title="Oops" alert action={{ label: 'Try again', onClick: () => {} }}>x</StatusScreen>);
    expect(screen.getByRole('alert')).toBeTruthy();
  });
});

describe('page not found', () => {
  it('says so and leads back to the events', () => {
    render(<NotFound />);
    expect(screen.getByRole('heading', { name: "We can't find that page." })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Back to events' }).getAttribute('href')).toBe('/');
  });
});

describe('something went wrong', () => {
  it('lets you try again without losing the menu', () => {
    const reset = vi.fn();
    render(<AppError reset={reset} />);
    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reset).toHaveBeenCalledOnce();
  });

  it('still works when the whole page fails, with its own document', () => {
    const reset = vi.fn();
    render(<GlobalError reset={reset} />, { container: document.documentElement });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reset).toHaveBeenCalledOnce();
  });
});

describe('offline notice', () => {
  const setOnline = (value: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(value);

  it('stays out of the way while connected', () => {
    setOnline(true);
    render(<OfflineNotice />);
    expect(screen.queryByText(/offline/i)).toBeNull();
  });

  it('appears when the connection drops and goes when it returns', () => {
    setOnline(true);
    render(<OfflineNotice />);
    act(() => { setOnline(false); window.dispatchEvent(new Event('offline')); });
    expect(screen.getByRole('status').textContent).toMatch(/You're offline/);
    act(() => { setOnline(true); window.dispatchEvent(new Event('online')); });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows at once if the page opens while offline', () => {
    setOnline(false);
    render(<OfflineNotice />);
    expect(screen.getByRole('status')).toBeTruthy();
  });
});
