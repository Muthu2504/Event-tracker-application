'use client';

import { useEffect, useState } from 'react';
import { Toast } from '@/components/ui/Toast';
import { readDraft } from './draft';

/** Offered once for each time the page loads. Later, Add event brings the draft back by itself. */
let offered = false;
export const offerAgain = () => { offered = false; };

/** After a reload: "Continue adding Type Jam?" */
export function DraftOffer({ formOpen, onContinue }: { formOpen: boolean; onContinue: () => void }) {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    if (offered) return;
    offered = true;
    const draft = readDraft();
    if (draft) setName(draft.values.title?.trim().slice(0, 60) || 'your event');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, []);
  useEffect(() => { if (formOpen) setName(null); }, [formOpen]);
  if (!name || formOpen) return null;
  return <Toast message={`Continue adding ${name}?`} seconds={15} onClose={() => setName(null)} action={{ label: 'Continue', run: onContinue }} />;
}
