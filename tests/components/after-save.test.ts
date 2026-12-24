import { describe, expect, it, vi } from 'vitest';
import type { EventActions } from '@/components/events/actions-type';
import { afterSave } from '@/components/events/Notices';
import { makeEvent } from '../fixtures';

async function offered(eventStart: string) {
  const event = makeEvent({ eventStart, registrationClose: null, submissionDeadline: null, eventEnd: null });
  const setToast = vi.fn();
  const save = afterSave({ setToast, setEvents: vi.fn() } as never, { listEvents: async () => [event] } as unknown as EventActions, vi.fn());
  await save({ ok: true, id: event.id, message: 'Saved.' }, true);
  return setToast.mock.lastCall![0].addDateFor;
}

describe('after an event is added', () => {
  it('offers a deadline only when the event is still ahead', async () => {
    expect(await offered('2099-01-01')).toBeTruthy();
    expect(await offered('2024-11-30T10:00')).toBeUndefined();
  });
});
