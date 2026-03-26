import type Dexie from 'dexie';

/**
 * Persistence-agnostic transaction boundary.
 * Application services depend on this interface, never on Dexie.transaction directly.
 */
export interface TransactionRunner {
  /**
   * Execute `fn` inside a transaction spanning the given tables.
   * If `fn` throws, the transaction is rolled back.
   */
  run<T>(tables: string[], mode: 'rw' | 'r', fn: () => Promise<T>): Promise<T>;
}

/**
 * Dexie-backed implementation. This is the only file that calls db.transaction().
 */
export class DexieTransactionRunner implements TransactionRunner {
  constructor(private readonly db: Dexie) {}

  async run<T>(tables: string[], mode: 'rw' | 'r', fn: () => Promise<T>): Promise<T> {
    const dexieMode = mode === 'rw' ? 'rw' : 'r';
    return this.db.transaction(dexieMode, tables, fn);
  }
}

/**
 * No-op implementation for unit tests using in-memory repositories.
 * Executes the function immediately without transaction isolation.
 *
 * Important: this runner does NOT provide rollback semantics. If `fn` throws
 * after partial writes to in-memory stores, those writes persist. Contract
 * tests that assert rollback behavior should be skipped for this backend.
 */
export class NoOpTransactionRunner implements TransactionRunner {
  async run<T>(_tables: string[], _mode: 'rw' | 'r', fn: () => Promise<T>): Promise<T> {
    return fn();
  }
}
