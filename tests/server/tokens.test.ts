import { expect, it } from 'vitest';
import { readToken, signToken } from '@/lib/server/tokens';

const now = new Date('2027-03-01T00:00:00Z');
const payload = { reminderId: 'r1', action: 'snooze' as const, exp: now.getTime() + 1000 };

it('reads back what it signed', () => {
  expect(readToken(signToken(payload, 'secret'), 'secret', now)).toEqual({ reminderId: 'r1', action: 'snooze' });
});
it('rejects altered, expired, foreign and malformed tokens', () => {
  const token = signToken(payload, 'secret');
  const forged = Buffer.from(JSON.stringify({ ...payload, action: 'registered' })).toString('base64url');
  expect(readToken(`${forged}.${token.split('.')[1]}`, 'secret', now)).toBeNull();
  expect(readToken(token, 'secret', new Date(now.getTime() + 2000))).toBeNull();
  expect(readToken(token, 'other', now)).toBeNull();
  for (const bad of ['', 'abc', 'a.b.c', `${token}x`]) expect(readToken(bad, 'secret', now)).toBeNull();
});
