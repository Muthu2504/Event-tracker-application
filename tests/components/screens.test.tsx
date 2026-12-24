// @vitest-environment jsdom
import './setup';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LoginForm } from '@/components/LoginForm';

describe('sign-in', () => {
  const start = async (confirm = vi.fn(async () => ({ ok: false, message: 'That code is wrong or has expired.' }))) => {
    const request = vi.fn(async () => ({ ok: true, message: '' }));
    render(<LoginForm requestCode={request} confirmCode={confirm} />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'me@example.com' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Send code' })); });
    return { request, confirm };
  };

  it('accepts a pasted code, submits it and clears a wrong one', async () => {
    const { confirm } = await start();
    await act(async () => { fireEvent.change(screen.getByLabelText('Digit 1'), { target: { value: '123456' } }); });
    expect(confirm).toHaveBeenCalledWith('me@example.com', '123456');
    expect(screen.getByText('That code is wrong or has expired.')).toBeTruthy();
    expect((screen.getByLabelText('Digit 1') as HTMLInputElement).value).toBe('');
  });

  it('waits before resending and lets the email be changed', async () => {
    await start();
    expect((screen.getByRole('button', { name: 'Resend in 30s' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Change email' }));
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('me@example.com');
  });
});
