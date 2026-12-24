import { handOver, joinShared } from '@/lib/shared-text';

const home = () => new Response(null, { status: 303, headers: { location: '/' } });

/** "Share to Pinned" on a phone lands here. It only fills in the form; nothing is saved until the person does. */
export async function POST(request: Request) {
  // The phone itself sends this. Another website has no reason to.
  if (request.headers.get('sec-fetch-site') === 'cross-site') return home();
  const form = await request.formData().catch(() => null);
  const text = form ? joinShared({ title: form.get('title'), text: form.get('text'), url: form.get('url') }) : '';
  if (!text) return home();
  return new Response(handOver(text), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

export const GET = home;
