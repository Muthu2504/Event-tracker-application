/** On or off, taking effect at once. */
export function Switch({ on, label, onChange, disabled }: {
  on: boolean; label: string; onChange: (on: boolean) => void; disabled?: boolean;
}) {
  return (
    <button type="button" role="switch" className="switch" aria-checked={on} aria-label={label} disabled={disabled}
      onClick={() => onChange(!on)} />
  );
}
