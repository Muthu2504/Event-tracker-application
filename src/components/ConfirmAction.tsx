'use client';

import { useState } from 'react';

export function ConfirmAction({ label, confirm }: { label: string; confirm: () => Promise<{ message: string }> }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function run() {
    setBusy(true);
    try {
      setMessage((await confirm()).message);
      setDone(true);
    } catch {
      setMessage("That didn't work. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="form">
      {!done && (
        <button type="button" className="btn primary lg" disabled={busy} onClick={run}>{label}</button>
      )}
      <p role="status">{message}</p>
    </div>
  );
}
