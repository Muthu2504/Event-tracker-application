'use client';

import { useId } from 'react';
import { Choices } from '@/components/ui/Choices';
import { DateInput } from '@/components/ui/DateInput';
import { Dialog } from '@/components/ui/Dialog';
import type { Query } from '@/lib/domain/query';
import { MODES, STATUSES } from '@/lib/domain/types';
import { MODE_LABEL, STATUS_LABEL } from './labels';

/** The filters this window owns; type and search have their own controls. */
export const SHEET_KEYS = ['mode', 'cost', 'status', 'country', 'tag', 'from', 'to'] as const;

const SORTS = [['deadline', 'Deadline'], ['date', 'Event date'], ['added', 'Recently added'], ['name', 'Name']];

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
  const prefix = useId();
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
            <div key={key} className="range-end">
              <label htmlFor={`${prefix}${key}`}>{key === 'from' ? 'From' : 'To'}</label>
              <DateInput id={`${prefix}${key}`} label={key === 'from' ? 'From' : 'To'} value={query[key] ?? ''}
                onChange={(v) => onChange({ [key]: v && v !== 'invalid' ? v : undefined })} />
            </div>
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
