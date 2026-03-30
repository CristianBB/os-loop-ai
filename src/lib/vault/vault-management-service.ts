import type {
  SecretRecordRepository,
  CredentialBindingRepository,
} from '@/lib/db/repositories/interfaces';
import type { SecretRecord, CredentialBinding, UUIDv7, IsoDateString } from '@/types';
import { encrypt, decrypt } from './vault-encryption-service';
import { getDerivedKey } from './vault-unlock-service';
import { validateBinding } from './binding-validation-service';
import type { BindingValidationContext } from './binding-validation-service';

// ── Secret CRUD ──

export async function addSecret(
  name: string,
  plaintext: string,
  secretRepo: SecretRecordRepository,
  idGen: () => UUIDv7,
  tsGen: () => IsoDateString,
): Promise<SecretRecord> {
  const key = getDerivedKey();

  // Auto-deduplicate: if a secret with this name exists, suffix with -2, -3, etc.
  let uniqueName = name;
  if (await secretRepo.getByName(uniqueName)) {
    let suffix = 2;
    while (await secretRepo.getByName(`${name}-${suffix}`)) {
      suffix++;
    }
    uniqueName = `${name}-${suffix}`;
  }

  const { ciphertext, iv } = await encrypt(key, plaintext);
  const now = tsGen();
  const record: SecretRecord = {
    id: idGen(),
    name: uniqueName,
    encryptedValue: ciphertext,
    iv,
    createdAt: now,
    updatedAt: now,
  };
  await secretRepo.put(record);
  return record;
}

export async function updateSecretValue(
  secretId: UUIDv7,
  newPlaintext: string,
  secretRepo: SecretRecordRepository,
  tsGen: () => IsoDateString,
): Promise<SecretRecord> {
  const key = getDerivedKey();
  const existing = await secretRepo.get(secretId);
  if (!existing) {
    throw new Error(`Secret not found: ${secretId}`);
  }
  const { ciphertext, iv } = await encrypt(key, newPlaintext);
  const updated: SecretRecord = {
    ...existing,
    encryptedValue: ciphertext,
    iv,
    updatedAt: tsGen(),
  };
  await secretRepo.put(updated);
  return updated;
}

export async function deleteSecret(
  secretId: UUIDv7,
  secretRepo: SecretRecordRepository,
  bindingRepo: CredentialBindingRepository,
  tsGen: () => IsoDateString,
): Promise<void> {
  const bindings = await bindingRepo.getBySecretId(secretId);
  const now = tsGen();
  for (const binding of bindings) {
    if (binding.revokedAt === null) {
      await bindingRepo.put({ ...binding, revokedAt: now });
    }
  }
  await secretRepo.delete(secretId);
}

export async function listSecrets(
  secretRepo: SecretRecordRepository,
): Promise<Array<{ id: UUIDv7; name: string; createdAt: IsoDateString; updatedAt: IsoDateString }>> {
  const all = await secretRepo.getAll();
  return all
    .filter((r) => !r.name.startsWith('__vault_'))
    .map(({ id, name, createdAt, updatedAt }) => ({ id, name, createdAt, updatedAt }));
}

export async function decryptSecret(
  secretId: UUIDv7,
  secretRepo: SecretRecordRepository,
): Promise<string> {
  const key = getDerivedKey();
  const record = await secretRepo.get(secretId);
  if (!record) {
    throw new Error(`Secret not found: ${secretId}`);
  }
  return decrypt(key, record.encryptedValue, record.iv);
}

// ── Binding CRUD ──

export async function createBinding(
  fields: Omit<CredentialBinding, 'id' | 'createdAt' | 'revokedAt'>,
  bindingRepo: CredentialBindingRepository,
  secretRepo: SecretRecordRepository,
  idGen: () => UUIDv7,
  tsGen: () => IsoDateString,
): Promise<CredentialBinding> {
  const secret = await secretRepo.get(fields.secretId);
  if (!secret) {
    throw new Error(`Secret not found: ${fields.secretId}`);
  }
  const binding: CredentialBinding = {
    ...fields,
    id: idGen(),
    createdAt: tsGen(),
    revokedAt: null,
  };
  await bindingRepo.put(binding);
  return binding;
}

export async function revokeBinding(
  bindingId: UUIDv7,
  bindingRepo: CredentialBindingRepository,
  tsGen: () => IsoDateString,
): Promise<CredentialBinding> {
  const binding = await bindingRepo.get(bindingId);
  if (!binding) {
    throw new Error(`Binding not found: ${bindingId}`);
  }
  if (binding.revokedAt !== null) {
    throw new Error(`Binding already revoked: ${bindingId}`);
  }
  const revoked: CredentialBinding = { ...binding, revokedAt: tsGen() };
  await bindingRepo.put(revoked);
  return revoked;
}

export async function listBindingsForSecret(
  secretId: UUIDv7,
  bindingRepo: CredentialBindingRepository,
): Promise<CredentialBinding[]> {
  return bindingRepo.getBySecretId(secretId);
}

export async function listActiveBindings(
  bindingRepo: CredentialBindingRepository,
): Promise<CredentialBinding[]> {
  return bindingRepo.getActive();
}

// ── Binding Resolution ──

export async function resolveBinding(
  targetType: 'tool' | 'skill',
  targetId: string,
  scope: string,
  bindingRepo: CredentialBindingRepository,
  secretRepo: SecretRecordRepository,
  validationContext: BindingValidationContext,
  tsGen: () => IsoDateString,
): Promise<string> {
  // Throws early if vault is locked
  getDerivedKey();

  const bindings = await bindingRepo.getByTarget(targetType, targetId);
  const matching = bindings.find((b) => b.scope === scope && b.revokedAt === null);

  if (!matching) {
    throw new Error(`No active binding found for ${targetType}:${targetId} with scope ${scope}`);
  }

  const now = tsGen();
  const result = validateBinding(matching, validationContext, now);
  if (!result.valid) {
    throw new Error(`Binding validation failed: ${result.errors.join(', ')}`);
  }

  return decryptSecret(matching.secretId, secretRepo);
}
