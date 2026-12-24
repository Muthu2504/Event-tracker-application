'use client';

import { CircleAlert, Info, LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

type Outcome = { ok: boolean; message?: string };
/** `field` when the mistake is in what was typed. */
type Note = { text: string; bad?: boolean; field?: boolean };

const EMPTY = ['', '', '', '', '', ''];
const UNREACHABLE: Note = { text: 'Couldn’t reach Pinned. Check your connection and try again.', bad: true };
/** Supabase sends one address a new code once a minute at most. */
const WAIT = 60;

function Google() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** Google, or a six digit code by email. The same steps log someone in and sign them up. */
export function LoginForm({ requestCode, confirmCode, startGoogle, note: first = null, next = '/', open = false, practice = false }: {
  requestCode: (email: string) => Promise<Outcome>;
  confirmCode: (email: string, code: string, next: string) => Promise<Outcome | undefined>;
  startGoogle: (next: string) => Promise<Outcome & { url?: string }>;
  /** Why they are here, such as a cancelled Google login. */
  note?: Note | null;
  next?: string;
  /** Anyone can sign up. */
  open?: boolean;
  practice?: boolean;
}) {
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [digits, setDigits] = useState(EMPTY);
  const [note, setNote] = useState<Note | null>(first);
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState<'google' | 'send' | 'check' | null>(null);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  // Back from Google's page the browser can show this one just as it was left.
  useEffect(() => {
    const back = (e: PageTransitionEvent) => { if (e.persisted) setBusy(null); };
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);

  // After a wrong code the boxes are open again only once the check is over.
  const wrong = step === 'code' && !!note?.field;
  const retype = step === 'code' && !!note?.bad;
  useEffect(() => {
    if (retype && !busy) boxes.current[0]?.focus();
  }, [retype, busy, note]);

  async function google() {
    setBusy('google');
    setNote(null);
    const result = await startGoogle(next).catch(() => null);
    if (result?.ok && result.url) return window.location.assign(result.url);
    setBusy(null);
    setNote(result ? { text: result.message ?? UNREACHABLE.text, bad: true } : UNREACHABLE);
  }

  async function send(again: boolean) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setNote({ text: email.trim() ? 'Check the email address. Something in it isn’t right.' : 'Write your email address first.', bad: true, field: true });
      return document.getElementById('email')?.focus();
    }
    setBusy('send');
    setNote(null);
    const result = await requestCode(email.trim()).catch(() => null);
    setBusy(null);
    if (!result?.ok) return setNote(result ? { text: result.message ?? UNREACHABLE.text, bad: true } : UNREACHABLE);
    setStep('code');
    setDigits(EMPTY);
    setWait(WAIT);
    setNote(again ? { text: 'New code sent. Only the newest one works.' } : null);
  }

  async function submit(code: string) {
    setBusy('check');
    setNote(null);
    let result: Outcome | undefined;
    let failed: Note | null = null;
    try {
      result = await confirmCode(email.trim(), code, next); // redirects when the code is right
    } catch (error) {
      unstable_rethrow(error); // the redirect itself
      failed = UNREACHABLE;
    }
    if (result && !result.ok) failed = { text: result.message ?? UNREACHABLE.text, bad: true, field: true };
    if (!failed) return; // on the way in
    setBusy(null);
    setNote(failed);
    setDigits(EMPTY);
  }

  /** Handles typing one digit or pasting the whole code. */
  function enter(index: number, value: string) {
    const typed = value.replace(/\D/g, '');
    if (!typed && value) return;
    const next = [...digits];
    if (!typed) next[index] = '';
    for (let i = 0; i < typed.length && index + i < 6; i++) next[index + i] = typed[i];
    setDigits(next);
    if (typed) boxes.current[Math.min(index + typed.length, 5)]?.focus();
    if (next.every(Boolean)) void submit(next.join(''));
  }

  const said = (
    <div className="login-said" aria-live="polite">
      {note && (
        <p id="login-note" className="login-note" data-bad={note.bad || undefined} role={note.bad ? 'alert' : undefined}>
          {note.bad ? <CircleAlert size={18} aria-hidden /> : <Info size={18} aria-hidden />}<span>{note.text}</span>
        </p>
      )}
    </div>
  );

  if (step === 'email') {
    return (
      <>
        <header>
          <h1>Know what’s next, before it’s gone</h1>
          <p>Save an event once. Pinned emails you before its dates pass.</p>
        </header>
        {said}
        <button type="button" className="btn alt google" disabled={!!busy} onClick={() => void google()}>
          <Google /> {busy === 'google' ? 'Opening Google…' : 'Continue with Google'}
        </button>
        <p className="login-or"><span>or</span></p>
        <form noValidate onSubmit={(e) => { e.preventDefault(); void send(false); }}>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input id="email" type="email" className="input" autoComplete="email" aria-invalid={note?.field}
              aria-describedby={note?.field ? 'login-note' : undefined} value={email} onChange={(e) => { setEmail(e.target.value); if (note?.bad) setNote(null); }} />
          </div>
          <button type="submit" className="btn main" disabled={!!busy}>{busy === 'send' ? 'Sending…' : 'Email me a code'}</button>
        </form>
        {(practice || open) && <p className="login-small">{practice ? 'Practice mode: any email works, with any six digits.' : 'New here? The same steps make your account. No password needed.'}</p>}
        <p className="login-small"><Link href="/privacy">Privacy</Link></p>
      </>
    );
  }

  return (
    <>
      <header>
        <h1>Check your email</h1>
        <p>{practice ? <>Practice mode: nothing was sent to <b>{email.trim()}</b>. Enter any six digits.</>
          : open ? <>We sent a six digit code to <b>{email.trim()}</b>. If it isn’t there in a minute, look in spam.</>
          : <>If <b>{email.trim()}</b> can log in here, a six digit code is on its way. Look in spam too.</>}</p>
      </header>
      <fieldset className="otp-row" disabled={!!busy} data-bad={wrong || undefined}>
        <legend>Six digit code</legend>
        {digits.map((digit, i) => (
          <input key={i} ref={(el) => { boxes.current[i] = el; }} className="otp" inputMode="numeric" autoFocus={i === 0}
            autoComplete={i === 0 ? 'one-time-code' : 'off'} aria-label={`Digit ${i + 1}`} aria-invalid={wrong || undefined} value={digit}
            onChange={(e) => enter(i, digit && e.target.value.length === 2 ? e.target.value.replace(digit, '') : e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Backspace' && !digit && i > 0) boxes.current[i - 1]?.focus();
            }} />
        ))}
      </fieldset>
      {busy === 'check' ? <p className="login-note" role="status"><LoaderCircle size={18} className="spinner" aria-hidden /><span>Checking the code…</span></p> : said}
      <div className="login-foot">
        <button type="button" className="text-btn" disabled={!!busy} onClick={() => { setStep('email'); setNote(null); setWait(0); }}>Use another email</button>
        <button type="button" className="text-btn" disabled={wait > 0 || !!busy} onClick={() => void send(true)}>
          {busy === 'send' ? 'Sending…' : wait > 0 ? `New code in ${wait}s` : 'Send a new code'}
        </button>
      </div>
    </>
  );
}
