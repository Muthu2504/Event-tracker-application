import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isAllowed } from '@/lib/server/auth';
import { supabaseConfigured } from '@/lib/server/env';

export async function proxy(request: NextRequest) {
  if (!supabaseConfigured()) {
    // Lets screens be built before the accounts exist, never in production.
    return process.env.NODE_ENV === 'production'
      ? new NextResponse('Eventry is not configured yet.', { status: 503 })
      : NextResponse.next();
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of list) response.cookies.set(name, value, options);
        },
      },
    },
  );

  const { data } = await supabase.auth.getUser();
  if (data.user?.email && isAllowed(data.user.email)) return response;
  return NextResponse.redirect(new URL('/login', request.url));
}

// Sign-in, email links, the timer and the calendar feed do their own checks.
export const config = {
  matcher: ['/((?!login|a/|api/|_next/|favicon.ico|icon.svg).*)'],
};
