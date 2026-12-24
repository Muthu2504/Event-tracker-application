'use client';

import { useState } from 'react';
import { Confirm } from './ui/Confirm';

export function LogoutConfirm({ email, signOut, onClose }: { email: string | null; signOut: () => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Confirm title="Log out of Pinned?" yes="Log out" no="Stay logged in" busy={busy} onNo={onClose}
      onYes={() => { setBusy(true); void signOut().finally(onClose); }}>
      {email
        ? `Your events are saved and reminder emails will still arrive. To come back, you’ll need a new code sent to ${email}.`
        : 'Your practice events stay on this computer.'}
    </Confirm>
  );
}
