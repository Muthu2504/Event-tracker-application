'use client';

import { DateTime } from 'luxon';
import { useState } from 'react';

const FORMATS = ['H:mm', 'h:mm a', 'h a'];

const show = (value: string) => {
  const time = DateTime.fromFormat(value, 'HH:mm');
  return time.isValid ? time.setLocale('en-US').toFormat('h:mm a') : '';
};

/** What people type ('6 pm', '18:30'), as 'HH:mm'; null when it is not a time. */
function parseTime(text: string): string | null {
  const clean = text.trim().toUpperCase().replace(/\./g, '').replace(/\s*([AP]M)$/, ' $1');
  for (const format of FORMATS) {
    const time = DateTime.fromFormat(clean, format, { locale: 'en-US' });
    if (time.isValid) return time.toFormat('HH:mm');
  }
  return null;
}

export function TimeInput({
  value, onChange, ...props
}: {
  value: string;
  onChange: (value: string) => void;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [text, setText] = useState(() => show(value));
  return (
    <input {...props} type="text" className="input" value={text} placeholder={props.placeholder ?? 'e.g. 6 PM'}
      autoComplete="off" aria-invalid={value === 'invalid' || undefined}
      onChange={(e) => {
        setText(e.target.value);
        onChange(parseTime(e.target.value) ?? (e.target.value.trim() ? 'invalid' : ''));
      }}
      onBlur={() => {
        const time = parseTime(text);
        if (time) setText(show(time));
      }} />
  );
}
