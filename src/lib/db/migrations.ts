import type { Transaction } from 'dexie';

export const MIGRATIONS: Record<number, (tx: Transaction) => Promise<void>> = {};
