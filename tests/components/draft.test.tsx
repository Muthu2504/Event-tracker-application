// @vitest-environment jsdom
import './setup';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { keepDraft, readDraft } from '@/components/events/draft';
import { offerAgain } from '@/components/events/DraftOffer';
import { Home } from '@/components/home/Home';
import { LogoutConfirm } from '@/components/LogoutConfirm';
import { SHARED_KEY } from '@/lib/shared-text';
import { IST } from '../fixtures';
import { harness, NOW } from './harness';

let h: ReturnType<typeof harness>;
beforeEach(() => { h = harness(); offerAgain(); });
const show = () => render(<Home events={[]} userTz={IST} now={NOW} actions={h.actions} warning={null} practice={false} />);
/** As a reload: the page is gone, only what the device keeps is left. */
const reload = () => { cleanup(); offerAgain(); show(); };
const add = () => act(async () => { window.dispatchEvent(new Event('pinned:add', { cancelable: true })); });
const sheet = () => within(screen.getByRole('dialog', { name: 'Add event' }));
const title = () => (sheet().getByLabelText('Title') as HTMLInputElement).value;
const type = (value: string) => fireEvent.change(sheet().getByLabelText('Title'), { target: { value } });

describe('an event that was not saved yet', () => {
  it('is offered after a reload, and comes back as it was', async () => {
    show(); await add(); type('Half written');
    reload();
    expect(screen.getByText('Continue adding Half written?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(title()).toBe('Half written');
    expect(sheet().getByText('Back where you left off')).toBeTruthy();
    expect(screen.queryByText('Continue adding Half written?')).toBeNull();
  });

  it('comes back with Add event too, when the offer was closed', async () => {
    show(); await add(); type('Half written');
    reload();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await add();
    expect(title()).toBe('Half written');
  });

  it('is forgotten once it is saved, discarded, cleared or the person logs out', async () => {
    show(); await add(); type('One');
    await act(async () => { fireEvent.click(sheet().getByRole('button', { name: 'Save event' })); });
    expect(readDraft()).toBeNull();

    await add(); type('Two');
    fireEvent.click(sheet().getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(readDraft()).toBeNull();

    await add(); type('Three');
    fireEvent.click(sheet().getByRole('button', { name: 'Clear form' }));
    expect(readDraft()).toBeNull();
    fireEvent.click(sheet().getByRole('button', { name: 'Undo' }));
    expect(readDraft()?.values.title).toBe('Three');

    cleanup();
    render(<LogoutConfirm email={null} signOut={async () => {}} onClose={vi.fn()} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Log out' })); });
    expect(readDraft()).toBeNull();
  });

  it('is still one event when it was saved but the answer never came', async () => {
    show(); await add(); type('Once');
    const { requestId } = readDraft()!;
    await h.actions.createEvent({ title: 'Once', timezone: IST }, { requestId });
    reload(); await add();
    await act(async () => { fireEvent.click(sheet().getByRole('button', { name: 'Save event' })); });
    expect(await h.store.listEvents()).toHaveLength(1);
  });

  it('is not kept for ever, and broken storage does no harm', () => {
    keepDraft({ values: { title: 'Old' }, requestId: 'x' }, Date.now() - 15 * 86_400_000);
    expect(readDraft()).toBeNull();
    localStorage.setItem('pinned-draft', '{"at":');
    expect(readDraft()).toBeNull();
  });
});

describe('text shared from another app', () => {
  it('opens the form and is read as if it was pasted, once', async () => {
    sessionStorage.setItem(SHARED_KEY, 'Type Jam\n10 April 2027, 5 PM\nVenue: City Hall');
    await act(async () => { show(); });
    expect(title()).toBe('Type Jam');
    expect((sheet().getByLabelText('Starts') as HTMLInputElement).value).toBe('10 Apr 2027, 5 PM');
    expect(await h.store.listEvents()).toHaveLength(0); // nothing is saved by sharing
    expect(sessionStorage.getItem(SHARED_KEY)).toBeNull();
  });
});
