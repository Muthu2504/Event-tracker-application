import { dispatchDue } from '@/lib/server/dispatch';
import { env } from '@/lib/server/env';
import { resendSend } from '@/lib/server/resend';
import { adminStore } from '@/lib/server/supabase';
import { safeEqual } from '@/lib/server/tokens';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Called every 5 minutes by the Supabase timer (supabase/timer.sql). */
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get('authorization') ?? '';
  if (!secret || !safeEqual(given, `Bearer ${secret}`)) return new Response('Unauthorized', { status: 401 });

  const result = await dispatchDue(adminStore(), resendSend(), new Date(), {
    appUrl: env('APP_URL').replace(/\/+$/, ''),
    secret: env('ACTION_SIGNING_SECRET'),
  });
  return Response.json(result);
}
