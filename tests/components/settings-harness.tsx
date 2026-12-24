import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { SettingsScreen, type SettingsActions } from '@/components/SettingsScreen';
import { DEFAULT_SETTINGS } from '@/lib/domain/reminders';
import { IST } from '../fixtures';
import { NOW } from './harness';

type Props = Parameters<typeof SettingsScreen>[0];

/** The settings page with actions that succeed, unless told otherwise. */
export function showSettings(props: Partial<Props> = {}, over: Partial<SettingsActions> = {}) {
  const actions = {
    updateSettings: vi.fn<SettingsActions['updateSettings']>(async () => ({ ok: true })),
    setEmailsOn: vi.fn<SettingsActions['setEmailsOn']>(async () => ({ ok: true })),
    sendTestEmail: vi.fn<SettingsActions['sendTestEmail']>(async () => ({ ok: true, message: 'Test sent.' })),
    saveName: vi.fn<SettingsActions['saveName']>(async () => ({ ok: true, message: 'Name saved.' })),
    regenerateFeedToken: vi.fn<SettingsActions['regenerateFeedToken']>(async () => 'new-token'),
    signOut: vi.fn<SettingsActions['signOut']>(async () => {}),
  };
  render(<SettingsScreen settings={{ timezone: IST, sendTime: '09:00', offsets: DEFAULT_SETTINGS.offsets }} emailsOn feedToken="old-token"
    appUrl="https://app.example" account={{ email: 'me@example.com', name: null }} deadlines={[]} now={NOW} actions={{ ...actions, ...over }} {...props} />);
  return actions;
}
