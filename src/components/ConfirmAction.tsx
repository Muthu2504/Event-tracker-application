'use client';

import Link from 'next/link';
import { useState } from 'react';

export function ConfirmAction({ label, when, does, confirm }: {
  label: string;
  /** The date this is about. */
  when?: string;
  /** What pressing the button does. The result takes its place. */
  does?: string;
  confirm: () => Promise<{ message: string }>;
}) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function run() {
    setBusy(true);
    try {
      setMessage((await confirm()).message);
      setDone(true);
    } catch {
      setMessage('That didn’t work. Try again.');
      setBusy(false);
    }
  }

  return (
    <div className="form">
      <div className="about">
        {when && <p>{when}</p>}
        {does && !done && <p>{does}</p>}
        {done && <p role="status">{message}</p>}
      </div>
      {!done && (
        <button type="button" className="btn main" disabled={busy} onClick={run}>{label}</button>
      )}
      {!done && <p role="status">{message}</p>}
      {done && <Link className="btn main" href="/">Open Pinned</Link>}
    </div>
  );
}
