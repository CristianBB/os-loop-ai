'use client';

import { createContext, useContext } from 'react';
import type { RunRuntimeManager } from '@/lib/runtime/run-runtime-manager';

export const RunRuntimeManagerContext = createContext<RunRuntimeManager | null>(null);

export function useRunRuntimeManager(): RunRuntimeManager {
  const manager = useContext(RunRuntimeManagerContext);
  if (!manager) throw new Error('useRunRuntimeManager must be used within RunRuntimeManagerContext.Provider');
  return manager;
}
