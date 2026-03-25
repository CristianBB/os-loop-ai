import type { AppDatabase } from '@/lib/db/database';
import { resetDatabase } from '@/lib/db/database';
import { lockVault } from '@/lib/vault/vault-unlock-service';

export async function resetEnvironment(db: AppDatabase): Promise<void> {
  const tableNames = db.tables.map((t) => t.name);

  for (const name of tableNames) {
    await db.table(name).clear();
  }

  lockVault();
  resetDatabase();
}
