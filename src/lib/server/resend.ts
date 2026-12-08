import 'server-only';
import { Resend } from 'resend';
import type { Send } from './dispatch';
import { env } from './env';

export function resendSend(): Send {
  const resend = new Resend(env('RESEND_API_KEY'));
  const from = env('EMAIL_FROM');
  const to = env('ALLOWED_EMAIL');

  return async (mail, idempotencyKey) => {
    const { error } = await resend.emails.send({ from, to, ...mail }, { idempotencyKey });
    // The same key with a changed body means an earlier attempt already went out.
    if (error && error.name !== 'invalid_idempotent_request') throw new Error(error.message);
  };
}
