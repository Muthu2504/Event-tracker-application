import type { LucideIcon } from 'lucide-react';

/** The one look for a list with nothing in it: a mark, a title, one sentence, and a button only when it leads somewhere. */
export function Empty({ icon: Icon, title, children, action }: {
  icon: LucideIcon;
  title: string;
  children: React.ReactNode;
  action?: { label: string; onClick: () => void; main?: boolean };
}) {
  return (
    <div className="blank" role="status">
      <span className="status-icon" aria-hidden="true"><Icon size={24} strokeWidth={1.75} /></span>
      <h2>{title}</h2>
      <p>{children}</p>
      {action && <button type="button" className={`btn ${action.main ? 'main' : 'alt'}`} onClick={action.onClick}>{action.label}</button>}
    </div>
  );
}
