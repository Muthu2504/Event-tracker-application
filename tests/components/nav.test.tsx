// @vitest-environment jsdom
import './setup';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Nav } from '@/components/Nav';

const path = vi.hoisted(() => ({ current: '/' }));
vi.mock('next/navigation', () => ({ usePathname: () => path.current }));

const top = () => within(screen.getByRole('banner'));
const bottom = () => within(screen.getByRole('navigation', { name: 'Main, bottom' }));
const add = () => top().getByRole('link', { name: 'Add event' });
const floating = () => screen.getAllByRole('link', { name: 'Add event' }).find((l) => !l.closest('header'));
const press = (el: Element) => {
  const click = new MouseEvent('click', { bubbles: true, cancelable: true });
  act(() => { el.dispatchEvent(click); });
  return click;
};

describe('the top bar', () => {
  it('has the name, which goes home, and Add event in the bar', () => {
    path.current = '/settings';
    render(<Nav />);
    expect(screen.getByRole('link', { name: 'Pinned, home' }).getAttribute('href')).toBe('/');
    expect(add().getAttribute('href')).toBe('/?add=1');
    expect(add().closest('header')).toBeTruthy();
  });

  it('opens the sheet in place on Home and Events', () => {
    for (const where of ['/', '/events']) {
      path.current = where;
      const opened = vi.fn();
      window.addEventListener('pinned:add', opened);
      const { unmount } = render(<Nav />);
      expect(press(add()).defaultPrevented).toBe(true);
      press(floating()!); // the floating button on a phone does the same
      expect(opened).toHaveBeenCalledTimes(2);
      window.removeEventListener('pinned:add', opened);
      unmount();
    }
  });

  it('goes to Home with the sheet open from any other page', () => {
    path.current = '/settings';
    const opened = vi.fn();
    window.addEventListener('pinned:add', opened);
    render(<Nav />);
    expect(press(add()).defaultPrevented).toBe(false);
    expect(opened).not.toHaveBeenCalled();
    expect(floating()).toBeUndefined(); // the phone button is only where the form opens in place
    window.removeEventListener('pinned:add', opened);
  });
});

describe('the places', () => {
  it('are listed once in the bar and once at the bottom of a phone, with the current one marked', () => {
    path.current = '/events';
    render(<Nav />);
    const names = (nav: string) => within(screen.getByRole('navigation', { name: nav })).getAllByRole('link').map((l) => l.textContent!.trim());
    expect(names('Main')).toEqual(['Home', 'Events']);
    expect(names('Main, bottom')).toEqual(['Home', 'Events', 'Log in']);
    for (const link of screen.getAllByRole('link', { name: 'Events' })) expect(link.getAttribute('aria-current')).toBe('page');
    for (const link of screen.getAllByRole('link', { name: 'Home' })) expect(link.getAttribute('aria-current')).toBeNull();
  });
});

describe('the account on a phone', () => {
  it('sits in the bottom bar with the same menu, marked while Settings is open', () => {
    path.current = '/settings';
    render(<Nav user={{ email: 'mu@example.com', name: 'Asha' }} />);
    const button = bottom().getByRole('button', { name: 'Account' });
    expect(button.getAttribute('aria-current')).toBe('page');
    fireEvent.click(button);
    expect(bottom().getAllByRole('menuitem').map((i) => i.textContent!.trim())).toEqual(['Activity', 'Settings', 'Use dark mode', 'Log out']);
    fireEvent.click(bottom().getByRole('menuitem', { name: 'Log out' }));
    expect(screen.getByRole('alertdialog', { name: 'Log out of Pinned?' })).toBeTruthy();
    path.current = '/';
  });
});

describe('the account', () => {
  const openMenu = () => {
    fireEvent.click(top().getByRole('button', { name: 'Account' }));
    return within(screen.getByRole('menu', { name: 'Account' }));
  };

  it('offers Log in when nobody is signed in, and never both', () => {
    path.current = '/';
    const { unmount } = render(<Nav user={null} />);
    expect(top().getByRole('link', { name: 'Log in' }).getAttribute('href')).toBe('/login');
    expect(screen.queryByRole('button', { name: 'Account' })).toBeNull();
    unmount();
    render(<Nav user={{ email: 'mu@example.com' }} />);
    expect(screen.queryByRole('link', { name: 'Log in' })).toBeNull();
  });

  it('shows who you are, Settings, the theme, and Log out last', () => {
    render(<Nav user={{ email: 'mu@example.com', name: 'Asha' }} />);
    expect(top().getByRole('button', { name: 'Account' }).textContent).toBe('A');
    const menu = openMenu();
    expect(menu.getByText('Asha')).toBeTruthy();
    expect(menu.getByText('mu@example.com')).toBeTruthy();
    expect(menu.getAllByRole('menuitem').map((i) => i.textContent!.trim())).toEqual(['Activity', 'Settings', 'Use dark mode', 'Log out']);
    expect(menu.getByRole('menuitem', { name: 'Settings' }).getAttribute('href')).toBe('/settings');
    expect(menu.getByRole('menuitem', { name: 'Log out' }).className).toBe('danger');
  });

  it('switches the theme and offers the other one next', () => {
    document.documentElement.dataset.theme = 'light';
    render(<Nav user={{ email: 'mu@example.com' }} />);
    fireEvent.click(openMenu().getByRole('menuitem', { name: 'Use dark mode' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    fireEvent.click(openMenu().getByRole('menuitem', { name: 'Use light mode' }));
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('asks before logging out, with staying as the safe answer', async () => {
    const signOut = vi.fn(async () => {});
    render(<Nav user={{ email: 'mu@example.com' }} signOut={signOut} />);
    fireEvent.click(openMenu().getByRole('menuitem', { name: 'Log out' }));
    const ask = within(screen.getByRole('alertdialog', { name: 'Log out of Pinned?' }));
    expect(document.activeElement).toBe(ask.getByRole('button', { name: 'Stay logged in' }));
    fireEvent.click(ask.getByRole('button', { name: 'Stay logged in' }));
    expect(signOut).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    fireEvent.click(openMenu().getByRole('menuitem', { name: 'Log out' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Log out' })); });
    expect(signOut).toHaveBeenCalledOnce();
  });

  it('closes on Escape and on a click elsewhere', () => {
    render(<Nav user={{ email: 'mu@example.com' }} />);
    openMenu();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    openMenu();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
