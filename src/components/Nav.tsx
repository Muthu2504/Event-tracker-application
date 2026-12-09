'use client';
import { Logo } from './Logo';

import { Bell, CalendarDays, List, Plus, SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/', label: 'Events', Icon: List },
  { href: '/calendar', label: 'Calendar', Icon: CalendarDays },
  { href: '/reminders', label: 'Reminders', Icon: Bell },
  { href: '/settings', label: 'Settings', Icon: SlidersHorizontal },
];

export function Nav() {
  const path = usePathname();

  // Events and Calendar open the form in place; elsewhere the link goes there first.
  const add = (e: React.MouseEvent) => {
    if (path !== '/' && path !== '/calendar') return;
    e.preventDefault();
    window.dispatchEvent(new Event('pinned:add'));
  };

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link href="/" className="logo">
          <Logo />
        </Link>
        <nav className="nav" aria-label="Main">
          {LINKS.map(({ href, label, Icon }) => (
            <Link key={href} href={href} className="nav-link" aria-current={path === href ? 'page' : undefined}>
              <Icon size={20} aria-hidden />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
        <div id="header-search" />
        <Link href="/?add=1" className="btn primary nav-add" onClick={add} aria-label="Add event" data-tip="Add event (N)">
          <Plus size={18} aria-hidden /> <span>Add event</span>
        </Link>
      </div>
    </header>
  );
}
