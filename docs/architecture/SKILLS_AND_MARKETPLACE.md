# OS Loop AI — Skills and Marketplace

> Defines the skill model, lifecycle states, marketplace operations, and resolution policy.

---

## Skill Source Types

| Type | Description |
|---|---|
| `builtin` | Shipped with the application. Cannot be modified, uninstalled, or disabled. Always available. |
| `marketplace` | Installed from the OS Loop marketplace. Subject to version tracking and update checks. |
| `local` | Created locally by the user via import, manual creation, or forking a marketplace skill. Fully editable. |
| `generated` | Created by the agent at runtime via the `skill_generate_local` decision. Starts as a draft. |
| `private` | User-created, never published. May contain sensitive bindings. Excluded from export and marketplace publication. |

---

## Skill Entity

| Field | Type | Description |
|---|---|---|
| `id` | `string` (UUIDv7) | Unique skill identifier. |
| `name` | `string` | Human-readable skill name. |
| `description` | `string` | What the skill does. Used in planner context and marketplace listings. |
| `version` | `string` (semver) | Semantic version (e.g., `1.0.0`). Incremented on each change. |
| `sourceType` | `SkillSourceType` | One of: `builtin`, `marketplace`, `local`, `generated`, `private`. |
| `lifecycleState` | `SkillLifecycleState` | Current lifecycle state (see below). |
| `marketplaceId` | `string \| null` | Marketplace identifier for skills installed from or published to the marketplace. |
| `author` | `string` | Author name or identifier. |
| `manifest` | `SkillManifest` | Capabilities, required bindings, permissions, input/output schema. |
| `code` | `string` | Executable skill code (declarative skill definition). |
| `config` | `Record<string, unknown> \| null` | User-configured settings for the skill. |
| `trustMetadata` | `TrustMetadata \| null` | Marketplace trust information. Null for local/generated/private skills. |
| `installedAt` | `string \| null` (ISO 8601) | When the skill was installed. Null for builtin skills. |
| `updatedAt` | `string` (ISO 8601) | Last modification timestamp. |
| `createdAt` | `string` (ISO 8601) | Creation timestamp. |

### SkillManifest

```typescript
interface SkillManifest {
  capabilities: string[];                   // What the skill can do (e.g., ['web-search', 'summarize'])
  requiredBindings: RequiredBinding[];      // Secrets/API keys the skill needs
  permissions: SkillPermission[];           // What the skill is allowed to access
  inputSchema: Record<string, unknown>;     // JSON Schema for skill input
  outputSchema: Record<string, unknown>;    // JSON Schema for skill output
  compatibilityRequirements: string[];      // Environment requirements (e.g., ['web-crypto'])
}

interface RequiredBinding {
  name: string;           // Binding name (e.g., 'api_key')
  scope: string;          // Binding scope (e.g., 'openai_api_key')
  description: string;    // What the binding is used for
  required: boolean;      // Whether the skill can function without this binding
}

interface SkillPermission {
  type: 'network' | 'storage' | 'vault' | 'conversation';
  scope: string;          // e.g., 'https://api.example.com/*' for network
  description: string;
}
```

### TrustMetadata

```typescript
interface TrustMetadata {
  verified: boolean;              // Whether the author is verified
  installCount: number;           // Total marketplace installs
  rating: number;                 // Average rating (0-5)
  ratingCount: number;            // Number of ratings
  lastAuditedAt: string | null;   // Last security audit timestamp
  securityStatus: 'unaudited' | 'audited' | 'flagged';
}
```

---

## Lifecycle States

```
draft ──→ validating ──→ validation_failed (→ back to draft for editing)
                    └──→ ready ──→ installed ──→ configured ──→ disabled
                                                            └──→ incompatible
                                                            └──→ update_available ──→ installed (after update)
```

| State | Description | Transitions To |
|---|---|---|
| `draft` | Initial creation. Skill code and manifest exist but have not been validated. | `validating` |
| `validating` | Validation is in progress (schema check, sandbox test, permission audit). | `ready`, `validation_failed` |
| `validation_failed` | Validation failed. Skill can be edited and re-submitted. | `draft` (for editing) |
| `ready` | Validated and available for installation or activation. | `installed` |
| `installed` | Active in the runtime. Can be invoked by the agent. | `configured`, `disabled`, `incompatible`, `update_available` |
| `configured` | Installed and all required bindings are configured. Fully operational. | `disabled`, `incompatible`, `update_available` |
| `disabled` | Manually disabled by the user. Remains installed but not invoked. | `installed` (re-enable) |
| `incompatible` | Cannot run in the current environment (e.g., missing browser API). | `installed` (if environment changes) |
| `update_available` | A newer marketplace version exists. User can update or dismiss. | `installed` (after update) |

---

## Skill Behaviors

### Draft Creation

- **User-initiated**: User opens the skill editor, writes manifest and code, saves as draft.
- **Agent-initiated**: Agent uses `skill_generate_local` decision. The runtime generates a draft skill from a description and constraints. Source type is `generated`.
- **Import**: User imports a JSON skill package. Imported skill enters `draft` state for validation.

### Validation

Validation checks (all must pass for `ready` state):

1. **Schema check**: Manifest conforms to `SkillManifest` schema. Input/output schemas are valid JSON Schema.
2. **Sandbox test**: Skill code is executed in a sandboxed environment with mock inputs. Must complete without errors.
3. **Permission audit**: Declared permissions are reviewed. Network permissions must specify explicit URL patterns (no wildcards beyond path).
4. **Binding check**: Required bindings are declared. Optional bindings are marked as such.

If any check fails, the skill moves to `validation_failed` with a detailed error report. The user or agent can edit and re-submit.

### Versioning

- All skills use semantic versioning (`major.minor.patch`).
- Each modification increments the version (patch for code changes, minor for manifest changes, major for breaking changes).
- Marketplace skills track both the local installed version and the latest marketplace version.

### Activation

1. Skill transitions from `ready` to `installed`.
2. If the skill has required bindings, user is prompted to configure them via the vault.
3. Once all required bindings are configured, skill transitions to `configured`.
4. The skill's summary (name + description + capabilities) is included in the planner context.

### Local Execution

- Skill code runs in a **sandboxed execution context** within the browser.
- The skill has access only to its declared permissions and bound secrets.
- Secrets are resolved at execution time from the vault (vault must be unlocked).
- Execution is time-limited (configurable timeout, default 30 seconds).
- Results are returned to the runtime loop as observations.

### Import / Export

- **Export format**: JSON package containing manifest, code, and metadata. Never includes secrets, bindings, or user configuration.
- **Import**: User provides a JSON package. Skill enters `draft` state for validation.
- **Private skills**: Skills with `sourceType: 'private'` are excluded from export.

### Agent-Generated Skills

1. Agent decides `skill_generate_local` with a description and constraints.
2. Runtime uses an LLM call to generate skill manifest and code.
3. Generated skill enters `draft` state with `sourceType: 'generated'`.
4. Automatic validation triggers immediately.
5. If validation passes, skill moves to `ready` → `installed`.
6. If validation fails, the error is fed back to the agent as an observation for retry.

### Forked Marketplace Skills

1. User selects "Fork" on a marketplace skill.
2. The skill is copied locally with `sourceType: 'local'` and a reference to the original `marketplaceId`.
3. The forked copy can be freely modified.
4. The forked copy does not receive marketplace updates (it is independent).

---

## Marketplace Operations

### Search

- Query by name, description, category, capability, or free text.
- Returns paginated results with TrustMetadata for each result.
- Search results include compatibility status for the current environment.
- Search is executed via Next.js API route (`/api/marketplace`). If marketplace is unavailable, search returns empty results gracefully.

### Detail View

- Full manifest, version history, author information, ratings, install count.
- Compatibility check result for the current environment.
- Required bindings list (so the user can see what secrets are needed before installing).

### Compatibility Check

- Validates that the current browser environment supports all `compatibilityRequirements` in the skill manifest.
- Checks that required browser APIs are available.
- Returns a compatibility report: `compatible`, `partially_compatible` (with warnings), or `incompatible` (with reasons).

### Install

1. Download manifest and code from marketplace.
2. Run validation (same as local validation).
3. If validation passes: skill enters `installed` state with `sourceType: 'marketplace'`.
4. If validation fails: installation is rejected with an error message.

### Update

1. Check installed marketplace skills against their latest marketplace versions.
2. If a newer version exists: set state to `update_available`.
3. User approves the update.
4. Download new version, validate, replace code and manifest (preserving user configuration and bindings).

### Fork to Local

See "Forked Marketplace Skills" above.

### Publish / Export

- Local skills can be exported as JSON packages for sharing.
- Publication to the marketplace is done via the Next.js API route (`/api/marketplace`).
- Publication requires user authentication (optional remote account).
- Private skills cannot be published.

---

## Resolution Policy (Locked)

When the agent needs a capability that it does not currently have:

1. **Check installed skills first**. Search by capability match among all skills in `installed` or `configured` state.
2. **Search marketplace second**. If no installed skill matches, query the marketplace.
3. **Generate a local skill last**. If no marketplace result is suitable, attempt to generate a new local skill.

This order is **mandatory** and **not configurable**. It enforces reuse over generation and community trust over ad-hoc creation.
