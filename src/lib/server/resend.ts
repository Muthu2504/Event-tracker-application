import 'server-only';
import { Resend } from 'resend';
import type { Send } from './dispatch';
import { isAllowed } from './auth';
import { env } from './env';

export function resendSend(): Send {
  const resend = new Resend(env('RESEND_API_KEY'));
  const from = env('EMAIL_FROM');

  return async (mail, idempotencyKey, to) => {
    if (!isAllowed(to)) throw new Error('This account may not use Pinned');
    const { error } = await resend.emails.send({ from, to, ...mail }, { idempotencyKey });
    if (error) throw new Error(error.message);
  };
}
