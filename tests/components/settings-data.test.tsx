// @vitest-environment jsdom
import './setup';
import { act, fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { keepDraft, readDraft } from '@/components/events/draft';
import { showSettings } from './settings-harness';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const press = (name: string) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
const account = () => fireEvent.click(screen.getByRole('tab', { name: 'Account' }));

describe('deleting the account', () => {
  it('asks first, and nothing happens when it is kept', async () => {
    const { deleteAccount } = showSettings();
    account();
    await press('Delete');
    await press('Keep it');
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it('erases, forgets the draft and leaves', async () => {
    const leave = vi.fn();
    keepDraft({ values: { title: 'x' }, requestId: 'r' });
    showSettings({ leave });
    account();
    await press('Delete');
    await press('Delete everything');
    expect(leave).toHaveBeenCalledWith('/login?why=deleted');
    expect(readDraft()).toBeNull();
  });

  it('says so when it failed, and stays', async () => {
    const leave = vi.fn();
    showSettings({ leave }, { deleteAccount: async () => ({ ok: false, message: 'Couldn’t delete your account.' }) });
    account();
    await press('Delete');
    await press('Delete everything');
    expect(leave).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('Couldn’t delete your account.');
  });

  it('is not offered in practice mode, where there is no account', () => {
    showSettings({ account: { email: null, name: null } });
    account();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Download' })).toBeTruthy();
  });
});

it('says when the download failed', async () => {
  showSettings({}, { downloadEvents: async () => { throw new Error('offline'); } });
  account();
  await press('Download');
  expect(screen.getByRole('alert').textContent).toContain('Couldn’t download your events.');
});
