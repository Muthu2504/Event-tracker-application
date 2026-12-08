import { buildFeed } from '@/lib/server/ics';
import { adminStore } from '@/lib/server/supabase';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const notFound = () => new Response('Not found', { status: 404 });
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return notFound();

  const admin = adminStore();
  const userId = await admin.findUserByFeedToken(token);
  if (!userId) return notFound();

  const events = await admin.forUser(userId).listEvents();
  return new Response(buildFeed(events, new Date()), {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'private, no-store' },
  });
}
