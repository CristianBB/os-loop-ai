import type { BootStep } from '../types';

export const DEFAULT_BOOT_STEPS: BootStep[] = [
  {
    name: 'load_documents',
    order: 1,
    execute: async (context) => {
      const count = await context.agentDocumentRepo.count();
      if (count === 0) {
        throw new Error('No agent documents found. Bootstrap may not have completed.');
      }
    },
  },
  {
    name: 'hydrate_memory',
    order: 2,
    execute: async () => {
      // Will load memory entries in a future phase
    },
  },
  {
    name: 'initialize_registries',
    order: 3,
    execute: async () => {
      // Will set up skill/tool registries in a future phase
    },
  },
  {
    name: 'reconcile_scheduler',
    order: 4,
    execute: async () => {
      // Will check scheduled tasks in a future phase
    },
  },
  {
    name: 'prepare_sync_state',
    order: 5,
    execute: async () => {
      // Will initialize sync state in a future phase
    },
  },
];
