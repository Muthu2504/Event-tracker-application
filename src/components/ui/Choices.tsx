'use client';

import { useId } from 'react';

/**
 * One row of choices, all in view, one tap each. An optional group starts with
 * nothing selected, and a second tap lets go: no "Any" chip competing for attention.
 */
export function Choices({
  label, value, options, onChange, optional, joined,
}: {
  label: string;
  value: string;
  options: string[][];
  onChange: (value: string) => void;
  optional?: boolean;
  /** One bar instead of separate chips, for a choice that is always made. */
  joined?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className={`choices${joined ? ' joined' : ''}`}>
      <legend>{label}</legend>
      <div className="choice-set">
        {options.map(([option, text]) => (
          <label key={option}>
            <input type={optional ? 'checkbox' : 'radio'} name={name} checked={value === option}
              onChange={(e) => onChange(optional && !e.target.checked ? '' : option)} />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
