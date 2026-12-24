import { describe, expect, it } from 'vitest';
import { mayRead } from '@/lib/domain/robots';

describe('what a robots.txt allows', () => {
  it.each([
    ['', '/e', true],
    ['User-agent: *\nDisallow:', '/e', true],
    ['User-agent: *\nDisallow: /', '/e', false],
    ['User-agent: Googlebot\nDisallow: /', '/e', true],
    ['User-agent: *\nDisallow: /\nAllow: /events/', '/events/1', true],
    ['User-agent: *\nDisallow: /events/\nAllow: /events/', '/events/1', true],
    ['User-agent: *\nDisallow: /*/private$', '/a/private', false],
    ['User-agent: *\nDisallow: /*/private$', '/a/private/x', true],
    ['User-agent: *\nDisallow: /*?ref=', '/e?ref=1', false],
    ['User-agent: *\nDisallow: /\n\nUser-agent: PinnedLinkReader\nAllow: /', '/e', true],
    ['User-agent: *\nAllow: /\n\nUser-agent: pinnedlinkreader\nDisallow: /', '/e', false],
    ['User-agent: a\nUser-agent: *\nDisallow: / # all of it', '/e', false],
  ])('%j for %s: %s', (text, path, answer) => expect(mayRead(text, path)).toBe(answer));
});
