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

const SORTS = [['deadline', 'Deadline'], ['date', 'Event date'], ['added', 'Newest'], ['name', 'Name']];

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
    <Choices optional label={label} value={query[key] ?? ''} options={options}
      onChange={(value) => onChange({ [key]: value || undefined })} />
  );
  const none = SHEET_KEYS.every((key) => !query[key]);

  return (
    <Dialog title="Filters" onClose={onClose}>
      <div className="filters">
        {choices('status', 'Status', STATUSES.map((s) => [s, STATUS_LABEL[s]]))}
        <div className="filter-row">
          {choices('mode', 'Mode', MODES.map((m) => [m, MODE_LABEL[m]]))}
          {choices('cost', 'Cost', [['free', 'Free'], ['paid', 'Paid']])}
        </div>
        {(countries.length > 0 || tags.length > 0) && (
          <div className="filter-row">
            {countries.length > 0 && choices('country', 'Country', countries.map((c) => [c, c]))}
            {tags.length > 0 && choices('tag', 'Tag', tags.map((t) => [t, t]))}
          </div>
        )}
        <fieldset className="date-range">
          <legend>Event starts</legend>
          <div className="range">
            {([['from', 'From'], ['to', 'To']] as const).map(([key, label]) => (
              <div key={key} className="range-end">
                <label className="sr-only" htmlFor={`${prefix}${key}`}>{label}</label>
                <DateInput id={`${prefix}${key}`} label={label} placeholder={label} value={query[key] ?? ''}
                  onChange={(v) => onChange({ [key]: v && v !== 'invalid' ? v : undefined })} />
              </div>
            ))}
          </div>
        </fieldset>
        {sortable && (
          <div className="sort-block">
            <Choices joined label="Sort by" value={query.sort} options={SORTS}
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
