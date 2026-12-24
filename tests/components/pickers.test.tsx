// @vitest-environment jsdom
import './setup';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { DateInput } from '@/components/ui/DateInput';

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
    expect(field().value).toBe('20 Mar 2027');
  });

  it.each(['20/3/2027', '20 Mar 2027', 'Mar 20, 2027', '2027-03-20', '20 march 2027'])('understands %s', (text) => {
    render(<Date_ />);
    type(text);
    expect(value).toBe('2027-03-20');
    expect(field().value).toBe('20 Mar 2027');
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
    expect(field().value).toBe('5 Apr 2027');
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

let time = '';
function When({ optional = false, start = '' }: { optional?: boolean; start?: string }) {
  const [v, setV] = useState({ date: start, time: optional ? '' : '09:00' });
  value = v.date;
  time = v.time;
  return (
    <>
      <label htmlFor="w">When</label>
      <DateInput id="w" label="When" value={v.date} time={v.time} timeOptional={optional} today="2027-03-12"
        onChange={(date, t = '') => setV({ date, time: t })} />
    </>
  );
}

describe('DateInput with a time', () => {
  const box = () => screen.getByLabelText('When') as HTMLInputElement;
  const calendar = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Open calendar for When' }));
    return screen.getByRole('dialog', { name: 'Choose a date' });
  };
  const times = (popup: HTMLElement) => within(within(popup).getByRole('group', { name: 'Time' }));

  it('picks the day and the time in one place, then closes on Done', () => {
    render(<When />);
    const popup = calendar();
    fireEvent.click(within(popup).getByRole('button', { name: 'March 20, 2027' }));
    fireEvent.click(times(popup).getByRole('button', { name: '6:30 PM' }));
    expect([value, time]).toEqual(['2027-03-20', '18:30']);
    expect(box().value).toBe('20 Mar 2027, 6:30 PM');
    fireEvent.click(within(popup).getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each([['20 Mar 2027 6 pm', '18:00'], ['Mar 20, 2027, 6:30 PM', '18:30'], ['20/3/2027 23:59', '23:59'], ['20 Mar 2027', '09:00']])(
    'understands %s', (text, expected) => {
      render(<When />);
      fireEvent.change(box(), { target: { value: text } });
      expect([value, time]).toEqual(['2027-03-20', expected]);
    },
  );

  it('lets an optional time be left out', () => {
    render(<When optional />);
    const popup = calendar();
    fireEvent.click(within(popup).getByRole('button', { name: 'March 20, 2027' }));
    expect(times(popup).getByRole('button', { name: 'No time' }).getAttribute('aria-pressed')).toBe('true');
    expect(box().value).toBe('20 Mar 2027');
  });
});
