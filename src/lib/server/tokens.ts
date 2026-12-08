import { createHmac, timingSafeEqual } from 'node:crypto';

export type EmailAction = 'registered' | 'snooze';

const sign = (body: string, secret: string) => createHmac('sha256', secret).update(body).digest('base64url');

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function signToken(p: { reminderId: string; action: EmailAction; exp: number }, secret: string): string {
  const body = Buffer.from(JSON.stringify(p)).toString('base64url');
  return `${body}.${sign(body, secret)}`;
}

export function readToken(token: string, secret: string, now: Date): { reminderId: string; action: EmailAction } | null {
  const [body, signature, ...rest] = token.split('.');
  if (!body || !signature || rest.length || !safeEqual(signature, sign(body, secret))) return null;
  const { reminderId, action, exp } = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  return exp > now.getTime() ? { reminderId, action } : null;
}
