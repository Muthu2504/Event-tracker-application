'use client';

import { Check } from 'lucide-react';
import { DateTime } from 'luxon';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useRef, useState } from 'react';
import { clockText } from '@/lib/domain/journey';
import type { ReminderSettings } from '@/lib/domain/reminders';
import { REMINDER_KINDS, type ReminderKind } from '@/lib/domain/types';
import { zoneChoices, zoneOptions } from './events/zones';
import { dropDraft } from './events/draft';
import { LogoutConfirm } from './LogoutConfirm';
import { readTheme, saveTheme, type Theme } from './theme';
import { Confirm } from './ui/Confirm';
import { InlineError } from './ui/InlineError';
import { MenuSelect } from './ui/MenuSelect';
import { Switch } from './ui/Switch';
import { Toast } from './ui/Toast';

type Said = { ok: boolean; message?: string };
export interface SettingsActions {
  updateSettings: (input: ReminderSettings) => Promise<{ ok: true } | { ok: false; errors: Record<string, string> }>;
  setEmailsOn: (on: boolean) => Promise<Said>;
  sendTestEmail: () => Promise<Said>;
  saveName: (name: string) => Promise<Said>;
  regenerateFeedToken: () => Promise<string>;
  signOut: () => Promise<void>;
  /** Every event, as the text of a spreadsheet file. */
  downloadEvents: () => Promise<string>;
  deleteAccount: () => Promise<Said>;
}

const TABS = [['emails', 'Emails'], ['display', 'Display'], ['calendar', 'Calendar'], ['account', 'Account']] as const;
type Tab = (typeof TABS)[number][0];

/** The days people usually pick; any other day already set is added to them. */
const USUAL = [7, 3, 2, 1, 0];
const MAX_PER_KIND = 5;
const BEFORE: Record<ReminderKind, string> = {
  registration: 'Before registration closes', submission: 'Before a submission is due', event_start: 'Before an event starts',
};
const daysLabel = (n: number) =>
  n === 0 ? 'Same day' : n === 7 ? '1 week' : n === 14 ? '2 weeks' : n === 1 ? '1 day' : `${n} days`;
const timeLabel = (t: string) => clockText(DateTime.fromISO(`2000-01-01T${t}`, { zone: 'utc' }).toJSDate(), 'utc');

/** Every half hour from 5 AM to 11 PM, and the time already set if it falls between. */
const sendTimes = (current: string) => {
  const slots = Array.from({ length: 37 }, (_, i) => `${String(5 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
  return (slots.includes(current) ? slots : [...slots, current].sort()).map((value) => ({ value, text: timeLabel(value) }));
};

type Where = ReminderKind | 'emails' | 'time' | 'zone' | 'name' | 'test' | 'feed' | 'copy' | 'download' | 'delete';
const NOT_SAVED = 'Couldn’t save this.';
/** Shown under its setting. Stays until it is closed, tried again, or that same setting is changed. */
interface Failed { where: Where; text: string; again?: () => void }

/** Beside the setting that was saved, for a few seconds. */
function Saved({ n }: { n: number | null }) {
  return <span aria-live="polite">{n !== null && <span key={n} className="filled-mark"><Check size={15} aria-hidden /> Saved</span>}</span>;
}

export function SettingsScreen({ settings, emailsOn, feedToken, appUrl, account, actions, leave = (url) => window.location.assign(url) }: {
  settings: ReminderSettings;
  emailsOn: boolean;
  feedToken: string;
  appUrl: string | null;
  /** `email` is null in practice mode. */
  account: { email: string | null; name: string | null };
  actions: SettingsActions;
  leave?: (url: string) => void;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('emails');
  const [mine, setMine] = useState(settings);
  const latest = useRef(settings); // the same as `mine`, for a save that starts later
  const saved = useRef(settings);
  const turns = useRef(0);
  const savedTurn = useRef(0);
  const [on, setOn] = useState(emailsOn);
  const [token, setToken] = useState(feedToken);
  const [name, setName] = useState(account.name ?? '');
  const [savedName, setSavedName] = useState(account.name ?? '');
  const [theme, setTheme] = useState<Theme>('auto');
  const [zones, setZones] = useState([settings.timezone]);
  const [origin, setOrigin] = useState(appUrl ?? '');
  const [note, setNote] = useState<{ text: string; n: number } | null>(null);
  const [failed, setFailed] = useState<Failed | null>(null);
  const [mark, setMark] = useState<{ where: Where; n: number } | null>(null);
  const [asking, setAsking] = useState<'feed' | 'logout' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);
  const say = (text: string) => setNote((last) => ({ text, n: (last?.n ?? 0) + 1 }));

  const show = (next: ReminderSettings) => { latest.current = next; setMine(next); };
  const tick = (where: Where) => setMark((last) => ({ where, n: (last?.n ?? 0) + 1 }));
  const fine = (where: Where) => {
    setFailed((last) => (last?.where === where ? null : last));
    setMark((last) => (last?.where === where ? null : last));
  };
  const markOf = (where: Where) => <Saved n={mark?.where === where ? mark.n : null} />;

  const errorOf = (where: Where) => failed?.where === where && <InlineError text={failed.text} again={failed.again} onClose={() => setFailed(null)} />;

  useEffect(() => {
    if (!mark) return;
    const timer = setTimeout(() => setMark(null), 4000);
    return () => clearTimeout(timer);
  }, [mark]);

  // The browser's zones, address and saved theme are only known here.
  useEffect(() => {
    setZones(zoneOptions(settings.timezone));
    setTheme(readTheme());
    if (!appUrl) setOrigin(window.location.origin);
  }, [settings.timezone, appUrl]);

  /** Every choice saves at once; one that fails goes back to what was saved. `change` starts from what is set now, so trying again keeps later changes. */
  async function save(where: Where, change: (now: ReminderSettings) => ReminderSettings) {
    const next = change(latest.current);
    const turn = ++turns.current;
    show(next);
    fine(where);
    let wrong: Failed;
    try {
      const result = await actions.updateSettings(next);
      if (result.ok) {
        if (turn > savedTurn.current) { savedTurn.current = turn; saved.current = next; }
        tick(where);
        router.refresh();
        return;
      }
      wrong = { where, text: Object.values(result.errors)[0] ?? NOT_SAVED };
    } catch {
      wrong = { where, text: NOT_SAVED, again: () => void save(where, change) };
    }
    if (turn !== turns.current) return; // a newer save holds this choice too, and will say how it went
    show(saved.current);
    setFailed(wrong);
  }
  const toggleDay = (kind: ReminderKind, day: number) => {
    const list = mine.offsets[kind];
    const days = (list.includes(day) ? list.filter((d) => d !== day) : [...list, day]).sort((a, b) => b - a);
    void save(kind, (now) => ({ ...now, offsets: { ...now.offsets, [kind]: days } }));
  };
  const run = async (action: () => Promise<Said>) => {
    setBusy(true);
    const result = await action().catch((): Said => ({ ok: false }));
    setBusy(false);
    return result;
  };
  async function switchEmails(next: boolean) {
    fine('emails');
    setOn(next);
    if ((await run(() => actions.setEmailsOn(next))).ok) { tick('emails'); router.refresh(); return; }
    setOn(!next);
    setFailed({
      where: 'emails', text: next ? 'Couldn’t turn emails on. They’re still off.' : 'Couldn’t turn emails off. They’re still on.',
      again: () => void switchEmails(next),
    });
  }
  async function keepName(value: string) {
    fine('name');
    const { ok, message } = await run(() => actions.saveName(value));
    if (ok) { setSavedName(value.trim()); tick('name'); router.refresh(); return; }
    setFailed({ where: 'name', text: message ?? NOT_SAVED, again: message ? undefined : () => void keepName(value) });
  }
  async function sendTest() {
    fine('test');
    const { ok, message } = await run(actions.sendTestEmail);
    if (ok) say(message ?? 'Test sent.');
    else setFailed({ where: 'test', text: message ?? 'The test didn’t send. Try again in a minute.' });
  }
  async function replaceFeed() {
    fine('feed');
    const { ok } = await run(async () => { setToken(await actions.regenerateFeedToken()); return { ok: true }; });
    setAsking(null);
    if (ok) say('Address replaced. The old one no longer works.');
    else setFailed({ where: 'feed', text: 'The address wasn’t replaced.', again: () => { fine('feed'); setAsking('feed'); } });
  }

  async function download() {
    fine('download');
    const { ok } = await run(async () => {
      const file = URL.createObjectURL(new Blob([await actions.downloadEvents()], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = file;
      a.download = `pinned-events-${DateTime.now().toFormat('yyyy-MM-dd')}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(file), 1000);
      return { ok: true };
    });
    if (ok) say('Your events are downloaded.');
    else setFailed({ where: 'download', text: 'Couldn’t download your events.', again: () => void download() });
  }
  async function deleteAccount() {
    fine('delete');
    const { ok, message } = await run(actions.deleteAccount);
    if (ok) {
      dropDraft();
      return leave('/login?why=deleted');
    }
    setAsking(null);
    setFailed({ where: 'delete', text: message ?? 'Couldn’t delete your account. Nothing has changed.' });
  }

  const move = (e: React.KeyboardEvent) => {
    const at = TABS.findIndex(([t]) => t === tab);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: TABS.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const [next] = TABS[(to + TABS.length) % TABS.length];
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  };
  const panel = (key: Tab) => ({ role: 'tabpanel', id: `panel-${key}`, 'aria-labelledby': `tab-${key}`, hidden: tab !== key });

  const feedUrl = `${origin.replace(/\/+$/, '')}/api/feed/${token}`;
  const zoneText = zoneChoices([mine.timezone])[0][1];

  return (
    <div className="page set">
      <h1>Settings</h1>
      <div className="seg set-tabs" role="tablist" aria-label="Settings" onKeyDown={move}>
        {TABS.map(([key, text]) => (
          <button key={key} type="button" role="tab" id={`tab-${key}`} aria-controls={`panel-${key}`} aria-selected={tab === key}
            tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}>{text}</button>
        ))}
      </div>

      <section {...panel('emails')}>
        <p>These apply to every event. You can switch off a single date on the event’s own page.</p>
        <div className="opts">
          <div className="opt">
            <div><b>Send reminder emails{markOf('emails')}</b><small>{account.email ?? 'Practice mode: no emails are sent, whatever you choose.'}</small></div>
            <Switch on={on} label="Send reminder emails" disabled={busy} onChange={(next) => void switchEmails(next)} />
          </div>
          {errorOf('emails')}
          {REMINDER_KINDS.map((kind) => {
            const list = mine.offsets[kind];
            const options = [...new Set([...USUAL, ...saved.current.offsets[kind], ...list])].sort((a, b) => b - a);
            return (
              <Fragment key={kind}>
                <div className="opt col">
                  <div><b>{BEFORE[kind]}{markOf(kind)}</b><small>{!list.length ? 'No emails for this date' : list.length === 1 ? '1 email' : `${list.length} emails`}</small></div>
                  <div className="days" role="group" aria-label={BEFORE[kind]}>
                    {options.map((day) => (
                      <button key={day} type="button" aria-pressed={list.includes(day)} onClick={() => toggleDay(kind, day)}
                        disabled={!on || (list.length >= MAX_PER_KIND && !list.includes(day))}>{daysLabel(day)}</button>
                    ))}
                  </div>
                </div>
                {errorOf(kind)}
              </Fragment>
            );
          })}
          <div className="opt stack">
            <div><b>Send at{markOf('time')}</b><small>In your time zone</small></div>
            <MenuSelect menuLabel="Send at" buttonLabel={`Send at: ${timeLabel(mine.sendTime)}`} value={mine.sendTime} disabled={!on}
              options={() => sendTimes(saved.current.sendTime)}
              onChange={(sendTime) => { if (sendTime !== mine.sendTime) void save('time', (now) => ({ ...now, sendTime })); }}>
              {timeLabel(mine.sendTime)}
            </MenuSelect>
          </div>
          {errorOf('time')}
          <div className="opt">
            <div><b>Coming and sent emails</b><small>Every reminder, in one list</small></div>
            <Link className="btn alt" href="/activity">See activity</Link>
          </div>
          <div className="opt">
            <div><b>Check that emails arrive</b><small>We’ll send one to you now.</small></div>
            <button type="button" className="btn alt" disabled={busy || !account.email} onClick={() => void sendTest()}>Send test</button>
          </div>
          {errorOf('test')}
        </div>
      </section>

      <section {...panel('display')}>
        <div className="opts">
          <div className="opt stack">
            <div><b>Time zone{markOf('zone')}</b><small>For dates and email times</small></div>
            <MenuSelect menuLabel="Time zone" buttonLabel={`Time zone: ${zoneText}`} value={mine.timezone}
              options={() => zoneChoices(zones).map(([value, text]) => ({ value, text }))}
              onChange={(timezone) => { if (timezone !== mine.timezone) void save('zone', (now) => ({ ...now, timezone })); }}>
              <span className="cut-text">{zoneText}</span>
            </MenuSelect>
          </div>
          {errorOf('zone')}
          <div className="opt stack">
            <div><b>Theme</b><small>On this device</small></div>
            <div className="seg" role="group" aria-label="Theme">
              {([['light', 'Light'], ['dark', 'Dark'], ['auto', 'Same as device']] as const).map(([key, text]) => (
                <button key={key} type="button" aria-pressed={theme === key} onClick={() => { setTheme(key); saveTheme(key); }}>{text}</button>
              ))}
            </div>
          </div>
          <div className="opt">
            <div><b>Put Pinned on your phone</b><small>Open this site on it, then choose “Add to Home screen” in the browser’s menu. On Android you can then share links and messages straight to Pinned.</small></div>
          </div>
        </div>
      </section>

      <section {...panel('calendar')}>
        <p>See your events in Google, Outlook or Apple Calendar.</p>
        <div className="opts">
          <div className="opt col">
            <div className="feed">
              <input className="input" readOnly aria-label="Calendar address" value={feedUrl} onFocus={(e) => e.target.select()} />
              <button type="button" className="btn alt" onClick={() => {
                (navigator.clipboard?.writeText(feedUrl) ?? Promise.reject()).then(() => { fine('copy'); say('Address copied.'); }, () => setFailed({ where: 'copy', text: 'Couldn’t copy. Select the address and copy it by hand.' }));
              }}>Copy</button>
            </div>
            <small>Paste this address into your calendar app. Keep it private: anyone who has it can see your events.</small>
          </div>
          {errorOf('copy')}
          <div className="opt">
            <div><b>Shared it by mistake?</b><small>A new address stops the old one.</small></div>
            <button type="button" className="btn alt" onClick={() => setAsking('feed')}>Replace</button>
          </div>
          {errorOf('feed')}
        </div>
      </section>

      <section {...panel('account')}>
        <div className="opts">
          {account.email ? (
            <>
              <form className="opt stack" onSubmit={(e) => { e.preventDefault(); void keepName(name); }}>
                <div className="opt-label"><label htmlFor="your-name"><b>Name</b></label>{markOf('name')}</div>
                <span className="name-edit">
                  <input id="your-name" className="input" value={name} autoComplete="name" maxLength={80} onChange={(e) => setName(e.target.value)} />
                  {name.trim() !== savedName && <button type="submit" className="btn main" disabled={busy}>Save</button>}
                </span>
              </form>
              {errorOf('name')}
              <div className="opt stack">
                <div><b>Email</b><small>You log in with this, and reminders go here.</small></div>
                <span className="cut-text">{account.email}</span>
              </div>
            </>
          ) : (
            <div className="opt"><div><b>Practice mode</b><small>Your events are saved on this computer. There is no account yet.</small></div></div>
          )}
          <div className="opt">
            <div><b>Your events as a file</b><small>Opens in Excel, Numbers or Google Sheets</small></div>
            <button type="button" className="btn alt" disabled={busy} onClick={() => void download()}>Download</button>
          </div>
          {errorOf('download')}
          <div className="opt">
            <div><b>Privacy</b><small>What Pinned keeps, and who receives it</small></div>
            <Link className="btn alt" href="/privacy">Read</Link>
          </div>
          <div className="opt">
            <div><b>Log out on this device</b></div>
            <button type="button" className="btn alt" onClick={() => setAsking('logout')}>Log out</button>
          </div>
          {account.email && (
            <div className="opt">
              <div><b>Delete your account</b><small>Erases your events, notes and reminders</small></div>
              <button type="button" className="btn alt danger-text" onClick={() => setAsking('delete')}>Delete</button>
            </div>
          )}
          {errorOf('delete')}
        </div>
      </section>

      {asking === 'feed' && (
        <Confirm title="Replace the calendar address?" yes="Replace address" no="Keep it" busy={busy} onNo={() => setAsking(null)}
          onYes={() => void replaceFeed()}>
          Calendars using the old address will stop updating. You’ll need to add the new one to each of them.
        </Confirm>
      )}
      {asking === 'delete' && (
        <Confirm title="Delete your account?" yes={busy ? 'Deleting…' : 'Delete everything'} no="Keep it" busy={busy} onNo={() => setAsking(null)}
          onYes={() => void deleteAccount()}>
          Your events, notes, plans and reminders will be erased, and no more emails will come. This can’t be undone. To keep a copy, download your events first.
        </Confirm>
      )}
      {asking === 'logout' && <LogoutConfirm email={account.email} signOut={actions.signOut} onClose={() => setAsking(null)} />}
      <div className="toast-area" aria-live="polite">
        {note && <Toast key={note.n} message={note.text} seconds={5} onClose={() => setNote(null)} />}
      </div>
    </div>
  );
}
