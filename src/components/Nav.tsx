'use client';

import { LibraryBig, Plus, Settings } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/', label: 'Library', Icon: LibraryBig },
  { href: '/settings', label: 'Settings', Icon: Settings },
];

export function Nav() {
  const path = usePathname();

  // On the Library the form opens in place; elsewhere the link goes there first.
  const add = (e: React.MouseEvent) => {
    if (path !== '/') return;
    e.preventDefault();
    window.dispatchEvent(new Event('eventry:add'));
  };

  return (
    <nav className="nav" aria-label="Main">
      <span className="brand">Eventry</span>
      <Link href="/?add=1" className="btn primary nav-add" onClick={add} aria-label="Add event">
        <Plus size={20} aria-hidden /> <span>Add event</span>
      </Link>
      {LINKS.map(({ href, label, Icon }) => (
        <Link key={href} href={href} className="nav-link" aria-current={path === href ? 'page' : undefined}>
          <Icon size={20} aria-hidden />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}
