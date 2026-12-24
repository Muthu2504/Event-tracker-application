// @vitest-environment jsdom
import './setup';
import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { requestAdd } from '@/components/events/add-request';
import { useSheet } from '@/components/events/EventSheet';

it('opens the form for a click made before the page was listening, once', () => {
  requestAdd();
  const first = renderHook(() => useSheet());
  expect(first.result.current[0]).toEqual({});
  first.unmount();
  expect(renderHook(() => useSheet()).result.current[0]).toBeNull();
});

it('does not reopen later for a click that was answered', () => {
  const first = renderHook(() => useSheet());
  act(() => requestAdd());
  expect(first.result.current[0]).toEqual({});
  first.unmount();
  expect(renderHook(() => useSheet()).result.current[0]).toBeNull();
});
