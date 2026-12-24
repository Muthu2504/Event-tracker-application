'use client';

import { useState } from 'react';
import { dropDraft } from './events/draft';
import { Confirm } from './ui/Confirm';

export function LogoutConfirm({ email, signOut, onClose }: { email: string | null; signOut: () => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Confirm title="Log out of Pinned?" yes="Log out" no="Stay logged in" busy={busy} onNo={onClose}
      onYes={() => { setBusy(true); dropDraft(); void signOut().finally(onClose); }}>
      {email
        ? `Your events are saved and reminder emails will still arrive. Come back any time with ${email}.`
        : 'Your practice events stay on this computer.'}
    </Confirm>
  );
}
