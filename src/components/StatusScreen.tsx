import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';

type Action = { label: string; href: string } | { label: string; onClick: () => void };

/** One look for every "nothing to show here" page: a mark, a heading, one sentence, one way forward. */
export function StatusScreen({
  icon: Icon, title, children, action, alert,
}: {
  icon: LucideIcon;
  title: string;
  children: React.ReactNode;
  action: Action;
  /** Set when something broke, so a screen reader says it straight away. */
  alert?: boolean;
}) {
  return (
    <div className="status" role={alert ? 'alert' : undefined}>
      <span className="empty-icon" aria-hidden="true"><Icon size={24} strokeWidth={1.75} /></span>
      <h1 className="h2">{title}</h1>
      <p className="muted">{children}</p>
      {'href' in action
        ? <Link className="btn primary" href={action.href}>{action.label}</Link>
        : <button type="button" className="btn primary" onClick={action.onClick}>{action.label}</button>}
    </div>
  );
}
