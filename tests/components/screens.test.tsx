// @vitest-environment jsdom
import './setup';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LoginForm } from '@/components/LoginForm';

vi.mock('next/navigation', () => ({ unstable_rethrow: () => {} }));

const WRONG = 'That code is wrong or has expired.';
type Props = Parameters<typeof LoginForm>[0];
const show = (over: Partial<Props> = {}) => {
  const props = {
    requestCode: vi.fn(async () => ({ ok: true })),
    confirmCode: vi.fn(async () => ({ ok: false, message: WRONG })),
    startGoogle: vi.fn(async () => ({ ok: false, message: 'Couldn’t open Google.' })),
    ...over,
  };
  render(<LoginForm {...props} />);
  return props;
};
const press = (name: string) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
const write = (value: string) => fireEvent.change(screen.getByLabelText('Email'), { target: { value } });
const toCode = async (over: Partial<Props> = {}) => {
  const props = show(over);
  write('me@example.com');
  await press('Email me a code');
  return props;
};

describe('logging in by email', () => {
  it('accepts a pasted code, submits it and clears a wrong one, ready for the next', async () => {
    const { confirmCode } = await toCode({ next: '/activity' });
    await act(async () => { fireEvent.change(screen.getByLabelText('Digit 1'), { target: { value: '123456' } }); });
    expect(confirmCode).toHaveBeenCalledWith('me@example.com', '123456', '/activity');
    expect(screen.getByRole('alert').textContent).toBe(WRONG);
    const first = screen.getByLabelText('Digit 1') as HTMLInputElement;
    expect(first.value).toBe('');
    expect(document.activeElement).toBe(first);
  });

  it('waits before another code and lets the email be changed', async () => {
    await toCode();
    expect(screen.getByRole('heading', { name: 'Check your email' })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'New code in 60s' }) as HTMLButtonElement).disabled).toBe(true);
    await press('Use another email');
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('me@example.com');
  });

  it('points out a missing or mistyped address without asking the server', async () => {
    const { requestCode } = show();
    await press('Email me a code');
    expect(screen.getByRole('alert').textContent).toBe('Write your email address first.');
    expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBe('true');
    write('me@example');
    expect(screen.queryByRole('alert')).toBeNull();
    await press('Email me a code');
    expect(screen.getByRole('alert').textContent).toMatch(/Check the email address/);
    expect(requestCode).not.toHaveBeenCalled();
  });

  it('never claims an email was sent when only some people can log in', async () => {
    await toCode();
    expect(screen.getByText(/can log in here, a six digit code is on its way/)).toBeTruthy();
  });
});

describe('logging in with Google', () => {
  it('says why it did not open, and stays ready', async () => {
    const { startGoogle } = show({ next: '/events' });
    await press('Continue with Google');
    expect(startGoogle).toHaveBeenCalledWith('/events');
    expect(screen.getByRole('alert').textContent).toBe('Couldn’t open Google.');
    expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBeNull();
    expect((screen.getByRole('button', { name: 'Continue with Google' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('shows why you are back here, and only a problem is an alert', () => {
    show({ note: { text: 'Google login was cancelled.' } });
    expect(screen.getByText('Google login was cancelled.')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
