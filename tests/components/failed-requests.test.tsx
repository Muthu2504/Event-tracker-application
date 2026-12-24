// @vitest-environment jsdom
import './setup';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmAction } from '@/components/ConfirmAction';
import { LoginForm } from '@/components/LoginForm';
import { showSettings } from './settings-harness';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }), unstable_rethrow: () => {} }));

const offline = () => Promise.reject(new Error('offline'));

describe('failed requests', () => {
  it('lets sign-in be tried again', async () => {
    render(<LoginForm requestCode={offline} confirmCode={async () => undefined} startGoogle={offline} />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'me@example.com' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Email me a code' })); });
    expect(screen.getByText('Couldn’t reach Pinned. Check your connection and try again.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Email me a code' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('keeps the email action button', async () => {
    render(<ConfirmAction label="Snooze 1 day" confirm={offline} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Snooze 1 day' })); });
    expect(screen.getByText('That didn’t work. Try again.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Snooze 1 day' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('says when the feed address was not replaced', async () => {
    showSettings({}, { regenerateFeedToken: offline });
    fireEvent.click(screen.getByRole('tab', { name: 'Calendar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Replace' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Replace address' })); });
    expect(screen.getByText('The address wasn’t replaced.')).toBeTruthy();
  });

  it('puts a choice back when it was not saved', async () => {
    showSettings({}, { updateSettings: offline });
    const day = within(screen.getByRole('group', { name: 'Before registration closes' })).getByRole('button', { name: '1 week' });
    await act(async () => { fireEvent.click(day); });
    expect(day.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByText('Couldn’t save this.')).toBeTruthy();
  });
});
