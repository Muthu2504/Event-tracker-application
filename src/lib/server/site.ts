import { env } from './env';

export const NEXT_COOKIE = 'pinned_next';

/** Our own address. In production it is the one that was set, never one a request claims. */
export const siteUrl = (host: string | null) =>
  process.env.NODE_ENV !== 'production' && host ? `http://${host}` : env('APP_URL').replace(/\/+$/, '');
