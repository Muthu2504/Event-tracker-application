'use client';

import { TimeInput } from '@/components/ui/TimeInput';
import { useEffect, useState } from 'react';
import { REMINDER_KINDS, type ReminderKind } from '@/lib/domain/types';
import { KIND_LABEL } from './events/labels';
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
  const [time, setTime] = useState(sendTime);
  const [days, setDays] = useState(() =>
    Object.fromEntries(REMINDER_KINDS.map((k) => [k, offsets[k].join(', ')])) as Record<ReminderKind, string>);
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
    const parsed = Object.fromEntries(
      REMINDER_KINDS.map((k) => [k, days[k].split(',').map((v) => v.trim()).filter(Boolean).map(Number)]),
    );
    if (Object.values(parsed).some((list) => list.some(Number.isNaN))) {
      return setStatus('Enter days as numbers, such as 3, 1.');
    }
    try {
      const result = await updateSettings({ timezone: zone, sendTime: time, offsets: parsed });
      setStatus(result.ok ? 'Settings saved. Reminders updated.' : Object.values(result.errors)[0]);
    } catch {
      setStatus("Couldn't save. Try again.");
    }
  }

  return (
    <div className="settings">
      <form className="panel-box form" onSubmit={save}>
        <h2 className="h2">Reminders</h2>
        <div className="field">
          <label htmlFor="zone">Timezone</label>
          <select id="zone" className="input" value={zone} onChange={(e) => setZone(e.target.value)}>
            {zones.map((z) => <option key={z}>{z}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="time">Send at</label>
          <TimeInput id="time" required value={time} onChange={setTime} />
        </div>
        {REMINDER_KINDS.map((kind) => (
          <div className="field" key={kind}>
            <label htmlFor={kind}>{KIND_LABEL[kind]}: days before</label>
            <input id={kind} className="input" inputMode="numeric" value={days[kind]}
              onChange={(e) => setDays({ ...days, [kind]: e.target.value })} />
          </div>
        ))}
        <div><button type="submit" className="btn primary">Save settings</button></div>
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
