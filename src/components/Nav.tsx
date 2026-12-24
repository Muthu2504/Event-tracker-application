'use client';

import { CalendarRange, House, LogIn, LogOut, Mail, Moon, Plus, SlidersHorizontal, Sun } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { faceOf } from '@/lib/art';
import { requestAdd } from './events/add-request';
import { Logo } from './Logo';
import { LogoutConfirm } from './LogoutConfirm';
import { isDark, saveTheme } from './theme';
import { Menu, MenuDivider, MenuItem, MenuLink } from './ui/Menu';

/** `email` is null in practice mode, which has no account. */
export interface Account { email: string | null; name?: string | null }

/** The top bar. On a phone: Home, Events and the account at the bottom, with Add event floating above them. */
export function Nav({ user = null, signOut = async () => {} }: { user?: Account | null; signOut?: () => Promise<void> }) {
  const path = usePathname();
  const [leaving, setLeaving] = useState(false);
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(isDark()), [path]);

  // Home and Events open the form in place; elsewhere the link goes to Home first.
  const inPlace = path === '/' || path === '/events';
  const add = (e: React.MouseEvent) => {
    if (!inPlace) return;
    e.preventDefault();
    requestAdd();
  };
  const home = path === '/' ? 'page' : undefined;
  const events = path === '/events' ? 'page' : path?.startsWith('/events/') ? 'true' : undefined;

  const name = user && (user.name || user.email || 'Practice mode');
  const face = user && { background: faceOf(user.email ?? 'practice') };
  const letter = <span aria-hidden>{name?.[0].toUpperCase()}</span>;

  const items = user && (
    <>
      <div className="who" role="presentation">
        <span className="face" style={face!}>{letter}</span>
        <span className="who-text"><b>{name}</b>{(user.name || !user.email) && <small>{user.email ?? 'Saved on this computer'}</small>}</span>
      </div>
      <MenuDivider />
      <MenuLink href="/activity"><Mail size={20} aria-hidden /> Activity</MenuLink>
      <MenuLink href="/settings"><SlidersHorizontal size={20} aria-hidden /> Settings</MenuLink>
      <MenuItem onSelect={() => { saveTheme(isDark() ? 'light' : 'dark'); setDark(isDark()); }}>
        {dark ? <Sun size={20} aria-hidden /> : <Moon size={20} aria-hidden />} {dark ? 'Use light mode' : 'Use dark mode'}
      </MenuItem>
      <MenuDivider />
      <MenuItem danger onSelect={() => setLeaving(true)}><LogOut size={20} aria-hidden /> Log out</MenuItem>
    </>
  );

  return (
    <>
      <header className="bar">
        <Link href="/" className="brand" aria-label="Pinned, home"><Logo /></Link>
        <nav className="places" aria-label="Main">
          <Link href="/" aria-current={home}>Home</Link>
          <Link href="/events" aria-current={events}>Events</Link>
        </nav>
        <div className="bar-end">
          <Link href="/?add=1" className="btn main bar-add" onClick={add} data-tip="Add event (N)">Add event</Link>
          {user ? (
            <Menu label="Account" className="face" style={face!} trigger={letter}>
              {items}
            </Menu>
          ) : (
            <Link href="/login" className="btn alt">Log in</Link>
          )}
        </div>
      </header>
      <nav className="tabs" aria-label="Main, bottom">
        <Link href="/" aria-current={home}><House size={22} aria-hidden /> Home</Link>
        <Link href="/events" aria-current={events}><CalendarRange size={22} aria-hidden /> Events</Link>
        {user ? (
          <Menu label="Account" current={path === '/settings' || path === '/activity'} trigger={<><span className="face" style={face!}>{letter}</span> Account</>}>{items}</Menu>
        ) : (
          <Link href="/login"><LogIn size={22} aria-hidden /> Log in</Link>
        )}
      </nav>
      {/* Only where the form opens in place. Elsewhere it would cover the switches on the right. */}
      {inPlace && <Link href="/?add=1" className="btn main fab" onClick={add} aria-label="Add event"><Plus size={26} aria-hidden /></Link>}
      {leaving && user && <LogoutConfirm email={user.email} signOut={signOut} onClose={() => setLeaving(false)} />}
    </>
  );
}
