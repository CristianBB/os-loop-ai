import type { BootStep } from '../types';
import { reconcileCoreDocuments } from '../services/core-document-reconciler';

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
    name: 'reconcile_core_documents',
    order: 2,
    execute: async (context) => {
      await reconcileCoreDocuments(context.agentDocumentRepo);
    },
  },
  {
    name: 'hydrate_memory',
    order: 3,
    execute: async () => {
      // Will load memory entries in a future phase
    },
  },
  {
    name: 'initialize_registries',
    order: 4,
    execute: async () => {
      // Will set up skill/tool registries in a future phase
    },
  },
  {
    name: 'reconcile_scheduler',
    order: 5,
    execute: async () => {
      // Will check scheduled tasks in a future phase
    },
  },
  {
    name: 'prepare_sync_state',
    order: 6,
    execute: async () => {
      // Will initialize sync state in a future phase
    },
  },
];
