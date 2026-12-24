import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isAllowed } from '@/lib/server/auth';
import { CLOSED_PAGE } from '@/lib/server/closed-page';
import { supabaseConfigured } from '@/lib/server/env';

export async function proxy(request: NextRequest) {
  if (!supabaseConfigured()) {
    // Lets screens be built before the accounts exist, never in production.
    return process.env.NODE_ENV === 'production'
      ? new NextResponse(CLOSED_PAGE, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } })
      : NextResponse.next();
  }

  // An action checks who is asking by itself, and can then send the page to log in. A redirect from here would only break it.
  if (request.method === 'POST' && request.headers.has('next-action')) return NextResponse.next();

  let response = NextResponse.next({ request });
  let headers: Record<string, string> = {};
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list, extra) => {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of list) response.cookies.set(name, value, options);
          headers = extra ?? {};
          for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
        },
      },
    },
  );

  const had = request.cookies.getAll().some((c) => /^sb-.+-auth-token/.test(c.name));
  const { data } = await supabase.auth.getUser();
  if (data.user?.email && isAllowed(data.user.email)) return response;
  const login = new URL('/login', request.url);
  const wanted = request.nextUrl.pathname + request.nextUrl.search;
  if (had) login.searchParams.set('why', 'ended');
  if (wanted !== '/') login.searchParams.set('next', wanted);
  const away = NextResponse.redirect(login);
  for (const cookie of response.cookies.getAll()) away.cookies.set(cookie);
  for (const [key, value] of Object.entries(headers)) away.headers.set(key, value);
  return away;
}

// The install file, its icons and the privacy page are for anyone. A share only hands its text on in the browser.
// Sign-in, email links, the timer and the calendar feed do their own checks.
export const config = {
  matcher: ['/((?!login|auth/|a/|api/|_next/|favicon.ico|icon.svg|apple-icon|icons/|manifest.webmanifest|share$|privacy$).*)'],
};
