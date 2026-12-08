// @vitest-environment jsdom
import './setup';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { DateInput } from '@/components/ui/DateInput';
import { TimeInput } from '@/components/ui/TimeInput';

let value = '';
function Date_({ start = '' }: { start?: string }) {
  const [v, setV] = useState(start);
  value = v;
  return (
    <>
      <label htmlFor="d">Deadline</label>
      <DateInput id="d" label="Deadline" value={v} today="2027-03-12" onChange={setV} />
    </>
  );
}
const field = () => screen.getByLabelText('Deadline') as HTMLInputElement;
const type = (text: string) => {
  fireEvent.change(field(), { target: { value: text } });
  fireEvent.blur(field());
};
const open = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Open calendar for Deadline' }));
  return screen.getByRole('dialog', { name: 'Choose a date' });
};

describe('DateInput', () => {
  it('is not a browser date field', () => {
    render(<Date_ start="2027-03-20" />);
    expect(field().type).toBe('text');
    expect(field().value).toBe('Mar 20, 2027');
  });

  it.each(['20/3/2027', '20 Mar 2027', 'Mar 20, 2027', '2027-03-20', '20 march 2027'])('understands %s', (text) => {
    render(<Date_ />);
    type(text);
    expect(value).toBe('2027-03-20');
    expect(field().value).toBe('Mar 20, 2027');
  });

  it('keeps what it cannot read, so saving can complain', () => {
    render(<Date_ />);
    type('31/2/2027');
    expect(field().value).toBe('31/2/2027');
    expect(value).toBe('invalid');
    type('');
    expect(value).toBe('');
  });

  it('picks a day from its own calendar', () => {
    render(<Date_ />);
    const popup = open();
    expect(within(popup).getByText('March 2027')).toBeTruthy();
    fireEvent.click(within(popup).getByRole('button', { name: 'Next month' }));
    fireEvent.click(within(popup).getByRole('button', { name: 'April 5, 2027' }));
    expect(value).toBe('2027-04-05');
    expect(field().value).toBe('Apr 5, 2027');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('moves with the arrow keys and closes on Escape', () => {
    render(<Date_ start="2027-03-31" />);
    const popup = open();
    const focused = () => document.activeElement!.getAttribute('aria-label');
    expect(focused()).toBe('March 31, 2027');
    fireEvent.keyDown(popup, { key: 'ArrowRight' });
    expect(focused()).toBe('April 1, 2027');
    fireEvent.keyDown(popup, { key: 'ArrowUp' });
    expect(focused()).toBe('March 25, 2027');
    fireEvent.keyDown(popup, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(value).toBe('2027-03-31');
  });

  it('sits right against the field when it has to open upward', () => {
    render(<Date_ />);
    field().parentElement!.getBoundingClientRect = () => ({ top: 600, bottom: 640, left: 20 }) as DOMRect;
    window.innerHeight = 700;
    const popup = open();
    expect(popup.style.bottom).toBe('106px'); // 700 - 600 + 6
    expect(popup.style.top).toBe('');
  });

  it('clears', () => {
    render(<Date_ start="2027-03-20" />);
    fireEvent.click(within(open()).getByRole('button', { name: 'Clear' }));
    expect(value).toBe('');
    expect(field().value).toBe('');
  });
});

describe('TimeInput', () => {
  function Time_() {
    const [v, setV] = useState('');
    value = v;
    return <TimeInput aria-label="Time" value={v} onChange={setV} />;
  }

  it.each([['6 pm', '18:00'], ['6:30PM', '18:30'], ['18:00', '18:00'], ['9am', '09:00'], ['23:59', '23:59']])(
    'understands %s',
    (text, expected) => {
      render(<Time_ />);
      const input = screen.getByLabelText('Time') as HTMLInputElement;
      expect(input.type).toBe('text');
      fireEvent.change(input, { target: { value: text } });
      fireEvent.blur(input);
      expect(value).toBe(expected);
    },
  );
});
