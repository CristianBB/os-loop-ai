import type { UUIDv7, SecretRecord, CredentialBinding } from '@/types';
import { DexieRepository } from './base.repository';
import type { SecretRecordRepository, CredentialBindingRepository } from './interfaces';

export class DexieSecretRecordRepository
  extends DexieRepository<SecretRecord>
  implements SecretRecordRepository
{
  async getByName(name: string): Promise<SecretRecord | undefined> {
    return this.table.where('name').equals(name).first();
  }
}

export class DexieCredentialBindingRepository
  extends DexieRepository<CredentialBinding>
  implements CredentialBindingRepository
{
  async getBySecretId(id: UUIDv7): Promise<CredentialBinding[]> {
    return this.table.where('secretId').equals(id).toArray();
  }

  async getByTarget(targetType: string, targetId: string): Promise<CredentialBinding[]> {
    return this.table
      .where('[targetType+targetId]')
      .equals([targetType, targetId])
      .toArray()
      .catch(() => {
        // Fallback: compound index not available, filter manually
        return this.table
          .where('targetType')
          .equals(targetType)
          .filter((b) => b.targetId === targetId)
          .toArray();
      });
  }

  async getActive(): Promise<CredentialBinding[]> {
    return this.table.filter((b) => b.revokedAt === null).toArray();
  }
}
