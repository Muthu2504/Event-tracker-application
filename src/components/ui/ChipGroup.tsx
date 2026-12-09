'use client';

/** Several choices that can all be on, one tap each. Same look as Choices. */
export function ChipGroup({
  label, value, options, onChange, max,
}: {
  label: string;
  value: string[];
  options: string[][];
  onChange: (value: string[]) => void;
  /** Once this many are on, the others wait until one is turned off. */
  max?: number;
}) {
  const full = max !== undefined && value.length >= max;
  return (
    <fieldset className="choices">
      <legend>{label}</legend>
      <div className="choice-set">
        {options.map(([option, text]) => {
          const on = value.includes(option);
          return (
            <label key={option}>
              <input type="checkbox" checked={on} disabled={full && !on}
                onChange={() => onChange(on ? value.filter((v) => v !== option) : [...value, option])} />
              <span>{text}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
