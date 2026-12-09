'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { ReminderKind } from '@/lib/domain/types';
import { zoneOptions } from './events/zones';

export function SettingsForm({
  timezone, sendTime, offsets, feedToken, appUrl, updateSettings, regenerateFeedToken, signOut,
}: {
  timezone: string;
  sendTime: string;
  offsets: Record<ReminderKind, number[]>;
  feedToken: string;
  appUrl: string | null;
  updateSettings: (input: unknown) => Promise<{ ok: true } | { ok: false; errors: Record<string, string> }>;
  regenerateFeedToken: () => Promise<string>;
  signOut: () => Promise<void>;
}) {
  const [zone, setZone] = useState(timezone);
  const [token, setToken] = useState(feedToken);
  const [zones, setZones] = useState([timezone]);
  const [origin, setOrigin] = useState(appUrl ?? '');
  const [status, setStatus] = useState('');
  const [confirming, setConfirming] = useState(false);

  // The browser's zone list and address are only known on the client.
  useEffect(() => {
    setZones(zoneOptions(timezone));
    if (!appUrl) setOrigin(window.location.origin);
  }, [timezone, appUrl]);

  const feedUrl = `${origin.replace(/\/+$/, '')}/api/feed/${token}`;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      const result = await updateSettings({ timezone: zone, sendTime, offsets });
      setStatus(result.ok ? 'Timezone saved. Reminder times follow it.' : Object.values(result.errors)[0]);
    } catch {
      setStatus("Couldn't save. Try again.");
    }
  }

  return (
    <div className="settings">
      <form className="panel-box form" onSubmit={save}>
        <h2 className="h2">Timezone</h2>
        <div className="field">
          <select id="zone" aria-label="Timezone" className="input" value={zone} onChange={(e) => setZone(e.target.value)}>
            {zones.map((z) => <option key={z}>{z}</option>)}
          </select>
          <p className="caption muted">Dates and reminder times are shown in this zone. Choose the days and time of day on the <Link className="link" href="/reminders">Reminders page</Link>.</p>
        </div>
        <div><button type="submit" className="btn primary">Save timezone</button></div>
      </form>

      <section className="panel-box form">
        <h2 className="h2">Calendar feed</h2>
        <p className="muted">Add this address to Google, Outlook or Apple Calendar. Anyone with it can see your events.</p>
        <input className="input" readOnly aria-label="Calendar feed address" value={feedUrl} onFocus={(e) => e.target.select()} />
        <div className="row wrap">
          <button type="button" className="btn secondary" onClick={() => {
            navigator.clipboard.writeText(feedUrl).then(() => setStatus('Address copied.'), () => setStatus('Select and copy it by hand.'));
          }}>Copy</button>
          {confirming ? (
            <>
              <button type="button" className="btn destructive" onClick={async () => {
                setConfirming(false);
                try {
                  setToken(await regenerateFeedToken());
                  setStatus('New address created. The old one no longer works.');
                } catch {
                  setStatus("Couldn't replace the address. Try again.");
                }
              }}>Replace address</button>
              <button type="button" className="btn ghost" onClick={() => setConfirming(false)}>Keep it</button>
            </>
          ) : (
            <button type="button" className="btn ghost" onClick={() => setConfirming(true)}>Regenerate</button>
          )}
        </div>
      </section>

      <p role="status">{status}</p>
      <div><button type="button" className="btn secondary" onClick={() => void signOut()}>Sign out</button></div>
    </div>
  );
}
