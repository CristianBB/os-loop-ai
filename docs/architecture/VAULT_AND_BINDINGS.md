# OS Loop AI — Vault and Bindings

> Defines the secret management model, encryption scheme, binding system, and security rules.

---

## Conceptual Model

```
Secret ──→ Binding ──→ Tool / Skill
```

- A **Secret** is an encrypted value stored locally in the browser (API key, token, credential).
- A **Binding** connects a secret to a specific tool or skill with scoped permissions.
- A **Tool** or **Skill** declares required bindings in its manifest.
- At execution time, the runtime resolves bindings to retrieve decrypted secret values — only if the vault is unlocked.

---

## Vault Encryption

### Key Derivation

- **Algorithm**: PBKDF2 (Web Crypto API)
- **Input**: User-chosen passphrase
- **Salt**: 16 bytes, cryptographically random, generated once per vault, stored alongside encrypted data
- **Iterations**: 600,000
- **Hash function**: SHA-256
- **Output key length**: 256 bits
- **Output key usage**: AES-GCM encryption and decryption

### Encryption

- **Algorithm**: AES-GCM (Web Crypto API)
- **IV**: 12 bytes, cryptographically random, generated per encryption operation
- **Authentication tag length**: 128 bits
- **Plaintext**: Secret value as UTF-8 encoded bytes
- **Ciphertext**: Stored as `ArrayBuffer` in IndexedDB alongside the IV

### Storage

- Encrypted secret blobs are stored in IndexedDB via Dexie.
- Each secret record includes: encrypted value, IV, and a reference to the vault salt.
- The vault salt is stored in a separate IndexedDB record (not encrypted — it is not a secret).
- The derived CryptoKey is held **only in memory** (in a non-persisted Zustand store field) while the vault is unlocked.

---

## Unlock Flow

1. User enters their vault passphrase.
2. The system derives a CryptoKey using PBKDF2 with the stored salt and the entered passphrase.
3. The system attempts to decrypt a known **verification token** (a specific secret stored at vault creation time with a known plaintext).
4. **If decryption succeeds**: The vault is unlocked. The derived CryptoKey is held in memory (Zustand store, non-persisted).
5. **If decryption fails**: The passphrase is incorrect. The user is prompted to retry. No key is stored.

### First-Time Setup

On first use, the user is prompted to create a vault passphrase. The system:
1. Generates a random 16-byte salt.
2. Derives a CryptoKey from the passphrase and salt.
3. Encrypts a verification token with the derived key.
4. Stores the salt and encrypted verification token in IndexedDB.

### Auto-Lock

The vault auto-locks (derived key is cleared from memory) on:
- Page unload / tab close
- Browser visibility change to `hidden` (configurable — can be disabled in AgentSettings)
- Explicit user lock action
- Configurable session timeout (default: 30 minutes of inactivity)

### No Recovery

There is no passphrase recovery mechanism. If the user forgets their passphrase, all vault secrets are permanently inaccessible. This is intentional — there is no server-side backup and no recovery key.

---

## Secret Entity

| Field | Type | Description |
|---|---|---|
| `id` | `string` (UUIDv7) | Unique secret identifier. |
| `name` | `string` | User-facing label (e.g., "OpenAI API Key"). |
| `encryptedValue` | `ArrayBuffer` | AES-GCM encrypted secret value. |
| `iv` | `Uint8Array` (12 bytes) | Initialization vector used for this encryption. |
| `createdAt` | `string` (ISO 8601) | Timestamp of secret creation. |
| `updatedAt` | `string` (ISO 8601) | Timestamp of last modification (re-encryption on value change). |

---

## Binding Entity

| Field | Type | Description |
|---|---|---|
| `id` | `string` (UUIDv7) | Unique binding identifier. |
| `secretId` | `string` | Foreign key to Secret. |
| `targetType` | `'tool' \| 'skill'` | What type of entity this binding connects to. |
| `targetId` | `string` | ID of the tool or skill this binding serves. |
| `scope` | `string` | Binding scope identifier (e.g., `'api_key'`, `'oauth_token'`, `'webhook_secret'`). Matches the `RequiredBinding.scope` declared in the skill manifest. |
| `allowedDomains` | `string[]` | URL patterns the decrypted secret can be sent to (e.g., `['https://api.openai.com/*']`). Enforced at the network request layer. |
| `allowedTools` | `string[]` | Tool IDs that can access the secret through this binding. Empty array means only the bound target. |
| `createdAt` | `string` (ISO 8601) | Timestamp of binding creation. |
| `revokedAt` | `string \| null` (ISO 8601) | Timestamp of revocation. Null if active. |

---

## Binding Resolution

At tool or skill execution time:

1. The runtime checks if the vault is unlocked. If locked, execution is paused and the user is prompted to unlock.
2. The runtime looks up bindings for the executing tool/skill by `targetType` and `targetId`.
3. For each required binding, the runtime decrypts the corresponding secret using the in-memory CryptoKey.
4. Decrypted values are passed to the tool/skill execution context. They are never stored in memory beyond the execution scope.
5. **Domain enforcement**: If the tool/skill makes a network request, the runtime checks the request URL against `allowedDomains`. Requests to non-allowed domains are blocked.

---

## Revocation

- A user can revoke a binding at any time by setting `revokedAt`.
- Revoked bindings are **immediately** non-functional. Any in-progress execution using a revoked binding will fail at the next secret access attempt.
- Revoked bindings are not deleted — they remain as an audit record.
- A user can delete a secret, which cascades: all bindings referencing that secret are automatically revoked.

---

## Security Rules (Locked)

1. **Secrets are NEVER included in planner context.** The LLM never sees decrypted secret values. Planner context includes binding metadata (name, scope, target) but never the actual values.
2. **Secrets are NEVER included in logs.** Event bus payloads, runtime logs, and observability data never contain decrypted values.
3. **Secrets are NEVER included in skill manifests or packages.** Export and publish operations strip all binding values.
4. **Secrets are NEVER included in skill packages.** Import/export JSON packages contain binding declarations but never secret values.
5. **Secrets are NEVER synced.** Even when sync is enabled, vault data is device-local only. Each device has its own vault with its own passphrase.
6. **Binding resolution happens at execution time only.** Secrets are not pre-loaded or cached. Each access requires a fresh decryption.
7. **Domain allowlists are enforced at the network request layer.** A tool cannot send a secret to a domain not listed in the binding's `allowedDomains`.
