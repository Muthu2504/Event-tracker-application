'use client';

import { unstable_rethrow } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

type Outcome = { ok: boolean; message?: string };

const EMPTY = ['', '', '', '', '', ''];
const UNREACHABLE = "Couldn't reach the server. Try again.";

export function LoginForm({
  requestCode, confirmCode,
}: {
  requestCode: (email: string) => Promise<Outcome>;
  confirmCode: (email: string, code: string) => Promise<Outcome | undefined>;
}) {
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [digits, setDigits] = useState(EMPTY);
  const [message, setMessage] = useState('');
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true);
    const result = await requestCode(email).catch(() => ({ ok: false, message: UNREACHABLE }));
    setBusy(false);
    setMessage(result.message ?? '');
    if (!result.ok) return;
    setStep('code');
    setDigits(EMPTY);
    setWait(30);
  }

  async function submit(code: string) {
    setBusy(true);
    let result: Outcome | undefined;
    try {
      result = await confirmCode(email, code); // redirects when the code is right
    } catch (error) {
      unstable_rethrow(error); // the redirect itself
      result = { ok: false, message: UNREACHABLE };
    }
    setBusy(false);
    if (result && !result.ok) {
      setMessage(result.message ?? '');
      setDigits(EMPTY);
      boxes.current[0]?.focus();
    }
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

  if (step === 'email') {
    return (
      <form className="form" onSubmit={send}>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" type="email" className="input" required autoComplete="email" autoFocus aria-describedby="login-note"
            value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <button type="submit" className="btn main" disabled={busy}>Send code</button>
        <p id="login-note" role="status" className="error-text">{message}</p>
      </form>
    );
  }

  return (
    <div className="form">
      <fieldset className="otp-row" disabled={busy}>
        <legend>Six digit code sent to {email}</legend>
        {digits.map((digit, i) => (
          <input key={i} ref={(el) => { boxes.current[i] = el; }} className="otp" inputMode="numeric" autoFocus={i === 0}
            autoComplete={i === 0 ? 'one-time-code' : 'off'} aria-label={`Digit ${i + 1}`} value={digit}
            onChange={(e) => enter(i, digit && e.target.value.length === 2 ? e.target.value.replace(digit, '') : e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Backspace' && !digit && i > 0) boxes.current[i - 1]?.focus();
            }} />
        ))}
      </fieldset>
      <p role="status" className="quiet">{message}</p>
      <div className="login-foot">
        <button type="button" className="text-btn" onClick={() => { setStep('email'); setMessage(''); }}>Change email</button>
        <button type="button" className="text-btn" disabled={wait > 0 || busy} onClick={() => void send()}>
          {wait > 0 ? `Resend in ${wait}s` : 'Resend code'}
        </button>
      </div>
    </div>
  );
}
