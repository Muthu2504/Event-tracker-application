'use client';

import { createContext, useContext, useState } from 'react';
import type { Query } from '@/lib/domain/query';
import type { Draft } from './EventDetail';

export interface Memory {
  query?: Query;
  drafts?: Record<string, Draft>;
  undo?: { id: string } | null;
}

const Context = createContext<Memory | null>(null);

/** Lives in the layout, so Events and Calendar do not start over on each visit. */
export function LibraryMemory({ children }: { children: React.ReactNode }) {
  const [memory] = useState<Memory>(() => ({}));
  return <Context.Provider value={memory}>{children}</Context.Provider>;
}

export const useMemory = () => useContext(Context);
