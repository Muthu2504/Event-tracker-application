import { NextResponse, type NextRequest } from 'next/server';
import { finishGoogle, safeNext } from '@/lib/server/auth';
import { isPractice } from '@/lib/server/practice';
import { NEXT_COOKIE, siteUrl } from '@/lib/server/site';
import { userClient } from '@/lib/server/supabase';

export const dynamic = 'force-dynamic';

/** Google sends people back here, logged in or not. */
export async function GET(request: NextRequest) {
  const next = safeNext(request.cookies.get(NEXT_COOKIE)?.value);
  const why = isPractice() ? null
    : await userClient().then((client) => finishGoogle(client, request.nextUrl.searchParams)).catch((error) => {
      console.error('Could not finish Google login:', error instanceof Error ? error.name : 'unknown');
      return 'google-failed' as const;
    });
  const to = new URL(why ? '/login' : next, siteUrl(request.headers.get('host')));
  if (why) {
    to.searchParams.set('why', why);
    if (next !== '/') to.searchParams.set('next', next);
  }
  const response = NextResponse.redirect(to);
  response.headers.set('cache-control', 'private, no-store');
  response.cookies.set(NEXT_COOKIE, '', { path: '/auth', maxAge: 0 });
  return response;
}
