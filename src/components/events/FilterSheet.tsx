'use client';

import { useId } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import type { Query } from '@/lib/domain/query';
import { MODES, STATUSES } from '@/lib/domain/types';
import { MODE_LABEL, STATUS_LABEL } from './labels';

/** The filters this window owns; type and search have their own controls. */
export const SHEET_KEYS = ['mode', 'cost', 'status', 'country', 'tag', 'from', 'to'] as const;

const SORTS = [['deadline', 'Deadline'], ['date', 'Event date'], ['added', 'Recently added'], ['name', 'Name']];

/** One row of choices, one tap each. */
function Choices({
  label, value, options, onChange,
}: {
  label: string;
  value: string;
  options: string[][];
  onChange: (value: string) => void;
}) {
  const name = useId();
  return (
    <fieldset className="choices">
      <legend>{label}</legend>
      {options.map(([option, text]) => (
        <label key={option}>
          <input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} />
          <span>{text}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function FilterSheet({
  query, countries, tags, sortable, results, onChange, onClose,
}: {
  query: Query;
  countries: string[];
  tags: string[];
  /** The calendar is always in date order. */
  sortable: boolean;
  results: number;
  onChange: (patch: Partial<Query>) => void;
  onClose: () => void;
}) {
  const choices = (key: 'mode' | 'cost' | 'status' | 'country' | 'tag', label: string, options: string[][]) => (
    <Choices label={label} value={query[key] ?? ''} options={[['', 'Any'], ...options]}
      onChange={(value) => onChange({ [key]: value || undefined })} />
  );
  const none = SHEET_KEYS.every((key) => !query[key]);

  return (
    <Dialog title="Filters" onClose={onClose}>
      <div className="filters">
        {choices('status', 'Status', STATUSES.map((s) => [s, STATUS_LABEL[s]]))}
        {choices('mode', 'Mode', MODES.map((m) => [m, MODE_LABEL[m]]))}
        {choices('cost', 'Cost', [['free', 'Free'], ['paid', 'Paid']])}
        {countries.length > 0 && choices('country', 'Country', countries.map((c) => [c, c]))}
        {tags.length > 0 && choices('tag', 'Tag', tags.map((t) => [t, t]))}
        <fieldset className="date-range">
          <legend>Starts</legend>
          {(['from', 'to'] as const).map((key) => (
            <label key={key}>
              <span>{key === 'from' ? 'From' : 'To'}</span>
              <input className="input" type="date" value={query[key] ?? ''}
                onChange={(e) => onChange({ [key]: e.target.value || undefined })} />
            </label>
          ))}
        </fieldset>
        {sortable && (
          <div className="sort-block">
            <Choices label="Sort by" value={query.sort} options={SORTS}
              onChange={(sort) => onChange({ sort: sort as Query['sort'] })} />
          </div>
        )}
      </div>
      <div className="form-actions between">
        <button type="button" className="btn ghost" disabled={none}
          onClick={() => onChange(Object.fromEntries(SHEET_KEYS.map((key) => [key, undefined])))}>
          Clear all
        </button>
        <button type="button" className="btn primary" onClick={onClose}>
          {results === 0 ? 'No events match' : `Show ${results} event${results === 1 ? '' : 's'}`}
        </button>
      </div>
    </Dialog>
  );
}
