import type { SecretBinding } from '@/types/secret-binding';
import type { SecretBindingRecord } from '../records/skill-records';

export function toSecretBindingRecord(domain: SecretBinding): SecretBindingRecord {
  return { ...domain };
}

export function fromSecretBindingRecord(record: SecretBindingRecord): SecretBinding {
  return { ...record };
}
