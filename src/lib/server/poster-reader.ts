import 'server-only';
import { DateTime } from 'luxon';
import type { PageInfo } from '@/lib/domain/page-info';
import { INSTRUCTIONS, readPosterAnswer } from '@/lib/domain/poster';
import { isPractice } from './practice';

export type PosterResult =
  | { ok: true; info: PageInfo; link?: string; sample?: true }
  | { ok: false; limit?: true };

/** `sample` answers with made-up details, so the screens can be tried before there is an AI account. Never in production. */
export type PosterMode = 'on' | 'sample' | 'off';

const MAX_BYTES = 1_000_000;
const PER_DAY = 20;
const TIMEOUT_MS = 40_000;

function service() {
  const { POSTER_AI_URL: url, POSTER_AI_KEY: key, POSTER_AI_MODEL: model } = process.env;
  return url?.startsWith('https://') && key && model ? { url: url.replace(/\/+$/, ''), key, model } : null;
}

export const posterMode = (): PosterMode => (service() ? 'on' : isPractice() ? 'sample' : 'off');

/**
 * Counted in this process: enough for one person, and it starts again when the server does.
 * The spending limit set with the AI provider is the real ceiling. Count in the database before opening to more people.
 */
const used = new Map<string, { day: string; count: number }>();
function underLimit(userId: string, now: Date): boolean {
  const day = now.toISOString().slice(0, 10);
  const count = used.get(userId)?.day === day ? used.get(userId)!.count : 0;
  if (count >= PER_DAY) return false;
  used.set(userId, { day, count: count + 1 });
  return true;
}

function sampleAnswer(now: Date) {
  const day = (n: number) => DateTime.fromJSDate(now, { zone: 'utc' }).plus({ days: n }).toFormat('d LLLL yyyy');
  const [start, registrationCloses] = [day(24), `Register by ${day(17)}`];
  return {
    text: `Sample Poster Workshop\n${start}\n10:30 AM\n${registrationCloses}\nSample Hall, Chennai\nSample Studio\nEntry fee ₹300`,
    title: 'Sample Poster Workshop', start, startTime: '10:30 AM', registrationCloses, place: 'Sample Hall, Chennai',
    organiser: 'Sample Studio', fee: 'Entry fee ₹300',
  };
}

/** Works with any provider that offers the common "chat completions" format, so changing model is a change of settings. */
async function ask(image: Buffer, to: NonNullable<ReturnType<typeof service>>, fetcher: typeof fetch): Promise<unknown> {
  const response = await fetcher(`${to.url}/chat/completions`, {
    method: 'POST',
    redirect: 'error', // the key goes to this address only
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'content-type': 'application/json', authorization: `Bearer ${to.key}` },
    body: JSON.stringify({
      model: to.model,
      temperature: 0,
      max_tokens: 4000,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: INSTRUCTIONS },
        { role: 'user', content: [
          { type: 'text', text: 'Copy the details from this picture.' },
          { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${image.toString('base64')}` } },
        ] },
      ],
    }),
  });
  if (!response.ok) throw new Error(`answered ${response.status}`);
  const content = (await response.json())?.choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw new Error('gave no answer');
  return JSON.parse(content.slice(content.indexOf('{'), content.lastIndexOf('}') + 1));
}

/** Reads one poster. The picture is passed on and forgotten: it is not saved or logged here. */
export async function readPoster(
  file: unknown, userId: string, { dayFirst, now = new Date(), fetcher = fetch }: { dayFirst: boolean; now?: Date; fetcher?: typeof fetch },
): Promise<PosterResult> {
  if (!(file instanceof Blob) || file.size > MAX_BYTES) return { ok: false };
  const image = Buffer.from(await file.arrayBuffer());
  if (image[0] !== 0xff || image[1] !== 0xd8 || image[2] !== 0xff) return { ok: false }; // the form always sends a JPEG
  const to = service();
  if (!to) {
    const sample = isPractice() && readPosterAnswer(sampleAnswer(now), now, { from: 'Sample' });
    return sample ? { ok: true, ...sample, sample: true } : { ok: false };
  }
  if (!underLimit(userId, now)) return { ok: false, limit: true };
  try {
    const result = readPosterAnswer(await ask(image, to, fetcher), now, { dayFirst });
    return result ? { ok: true, ...result } : { ok: false };
  } catch (error) {
    console.error('Could not read a poster:', error instanceof SyntaxError ? 'the answer was not JSON' : error instanceof Error ? error.message : 'unknown');
    return { ok: false };
  }
}
