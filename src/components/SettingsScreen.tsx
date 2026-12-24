'use client';

import { Check, CircleAlert, X } from 'lucide-react';
import { DateTime } from 'luxon';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useRef, useState } from 'react';
import { clockText, dayText } from '@/lib/domain/journey';
import type { ReminderSettings } from '@/lib/domain/reminders';
import { REMINDER_KINDS, type ReminderKind } from '@/lib/domain/types';
import type { Deadline } from '@/lib/server/reminders';
import { KIND_DATE } from './events/labels';
import { zoneChoices, zoneOptions } from './events/zones';
import { LogoutConfirm } from './LogoutConfirm';
import { readTheme, saveTheme, type Theme } from './theme';
import { Confirm } from './ui/Confirm';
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

type Where = ReminderKind | 'emails' | 'time' | 'zone' | 'name' | 'test' | 'feed' | 'copy';
const NOT_SAVED = 'Couldn’t save this.';
/** Shown under its setting. Stays until it is closed, tried again, or that same setting is changed. */
interface Failed { where: Where; text: string; again?: () => void }

/** Beside the setting that was saved, for a few seconds. */
function Saved({ n }: { n: number | null }) {
  return <span aria-live="polite">{n !== null && <span key={n} className="filled-mark"><Check size={15} aria-hidden /> Saved</span>}</span>;
}

export function SettingsScreen({ settings, emailsOn, feedToken, appUrl, account, deadlines, now, actions }: {
  settings: ReminderSettings;
  emailsOn: boolean;
  feedToken: string;
  appUrl: string | null;
  /** `email` is null in practice mode. */
  account: { email: string | null; name: string | null };
  deadlines: Deadline[];
  now: string;
  actions: SettingsActions;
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
  const [asking, setAsking] = useState<'feed' | 'logout' | null>(null);
  const [busy, setBusy] = useState(false);
  const say = (text: string) => setNote((last) => ({ text, n: (last?.n ?? 0) + 1 }));

  const show = (next: ReminderSettings) => { latest.current = next; setMine(next); };
  const tick = (where: Where) => setMark((last) => ({ where, n: (last?.n ?? 0) + 1 }));
  const fine = (where: Where) => {
    setFailed((last) => (last?.where === where ? null : last));
    setMark((last) => (last?.where === where ? null : last));
  };
  const markOf = (where: Where) => <Saved n={mark?.where === where ? mark.n : null} />;

  const errorOf = (where: Where) => failed?.where === where && (
    <div className="opt-error" role="alert">
      <CircleAlert size={18} aria-hidden />
      <div>
        <span>{failed.text}</span>
        {failed.again && <button type="button" className="text-btn" onClick={(e) => {
          // This button is about to go, so the keyboard returns to the setting.
          e.currentTarget.closest('.opt-error')?.previousElementSibling?.querySelector<HTMLElement>('button, input')?.focus();
          failed.again!();
        }}>Try again</button>}
      </div>
      <button type="button" className="toast-close" aria-label="Close" onClick={() => setFailed(null)}><X size={18} aria-hidden /></button>
    </div>
  );

  // Near the bottom of a phone it would open behind the bar.
  useEffect(() => {
    if (failed) document.querySelector('.opt-error')?.scrollIntoView?.({ block: 'nearest' });
  }, [failed]);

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
  const clock = new Date(now);
  const coming = deadlines.filter((d) => d.emailAt).sort((a, b) => a.emailAt!.localeCompare(b.emailAt!)).slice(0, 5);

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
            <div><b>Check that emails arrive</b><small>We’ll send one to you now.</small></div>
            <button type="button" className="btn alt" disabled={busy || !account.email} onClick={() => void sendTest()}>Send test</button>
          </div>
          {errorOf('test')}
        </div>
        {on && (
          <>
            <h2>Next emails</h2>
            {coming.length ? (
              <ul className="next-emails">
                {coming.map((d) => {
                  const at = new Date(d.emailAt!);
                  return (
                    <li key={`${d.eventId}:${d.kind}`}>
                      <Link href={`/events/${d.eventId}`}>
                        <b>{at <= clock ? 'On its way' : `${dayText(at, mine.timezone, clock)}, ${clockText(at, mine.timezone)}`}</b>
                        <span>{d.title}<small>{KIND_DATE[d.kind]} {dayText(new Date(d.deadlineAt), mine.timezone, clock)}</small></span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : <p>None planned. Events with a date ahead get their emails here.</p>}
          </>
        )}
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
            <div><b>Log out on this device</b></div>
            <button type="button" className="btn alt" onClick={() => setAsking('logout')}>Log out</button>
          </div>
        </div>
      </section>

      {asking === 'feed' && (
        <Confirm title="Replace the calendar address?" yes="Replace address" no="Keep it" busy={busy} onNo={() => setAsking(null)}
          onYes={() => void replaceFeed()}>
          Calendars using the old address will stop updating. You’ll need to add the new one to each of them.
        </Confirm>
      )}
      {asking === 'logout' && <LogoutConfirm email={account.email} signOut={actions.signOut} onClose={() => setAsking(null)} />}
      <div className="toast-area" aria-live="polite">
        {note && <Toast key={note.n} message={note.text} seconds={5} onClose={() => setNote(null)} />}
      </div>
    </div>
  );
}
