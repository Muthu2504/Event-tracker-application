import { expect, it } from 'vitest';
import { canonicalizeUrl } from '@/lib/domain/url';

it('drops tracking parameters, hash and trailing slash and lowercases the host', () => {
  expect(canonicalizeUrl('https://Site.com/e/?utm_source=ig&id=2#top')).toBe('https://site.com/e?id=2');
});
it('keeps the path case and other parameters', () => {
  expect(canonicalizeUrl('https://a.com/Event/ABC?ref=x')).toBe('https://a.com/Event/ABC?ref=x');
});
it('treats a bare domain the same with or without a slash', () => {
  expect(canonicalizeUrl('https://a.com/')).toBe(canonicalizeUrl('https://a.com'));
});
