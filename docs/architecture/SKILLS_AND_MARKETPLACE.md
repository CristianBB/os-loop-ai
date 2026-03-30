# OS Loop AI — Skills and Marketplace

> Defines the skill model, lifecycle states, marketplace operations, and resolution policy.

---

## Skill Source Types

| Type | Description |
|---|---|
| `builtin` | Shipped with the application. Cannot be modified, uninstalled, or disabled. Always available. |
| `marketplace` | Installed from a marketplace repository source. Subject to version tracking and update checks. |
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
| `sourceRepositoryUrl` | `string \| null` | URL of the repository source from which this skill was installed. `sourceRepositoryId` is tracked on `InstalledSkillRecord`, not here. |
| `author` | `string` | Author name or identifier. |
| `manifest` | `SkillManifest` | Capabilities, required bindings, permissions, input/output schema. |
| `moduleSource` | `string` | TypeScript runtime module source (compiled to JS and executed in browser sandbox). |
| `config` | `Record<string, unknown> \| null` | User-configured settings for the skill. |
| `trustMetadata` | `TrustMetadata \| null` | Repository-derived trust information. Null for local/generated/private skills. |
| `installedAt` | `string \| null` (ISO 8601) | When the skill was installed. Null for builtin skills. |
| `updatedAt` | `string` (ISO 8601) | Last modification timestamp. |
| `createdAt` | `string` (ISO 8601) | Creation timestamp. |

### SkillManifest

The runtime manifest declares the skill's capabilities, permissions, execution model, and sandbox constraints. It is embedded in `SkillVersion.manifest` (new model) and `SkillPackage.manifest` (legacy). Package-level metadata (`name`, `description`, `version`, `author`) lives on `SkillDefinition` / `SkillPackage`, not on the manifest itself. Registry-level metadata (`tags`, `category`) lives on the index/registry, not on the manifest.

```typescript
interface SkillManifest {
  schemaVersion: '2.0';
  capabilities: string[];                        // What the skill can do (e.g., ['web-search', 'summarize'])
  requiredBindings: SkillRequiredBinding[];      // Secrets/API keys the skill needs
  permissions: SkillPermission[];                // What the skill is allowed to access
  inputSchema: Record<string, unknown>;          // JSON Schema for skill input
  outputSchema: Record<string, unknown>;         // JSON Schema for skill output
  compatibilityRequirements: string[];           // Environment requirements (e.g., ['web-crypto', 'system_tools'])
  oauth: SkillOAuthDefinition[];                 // OAuth provider configurations
  llmUsage: SkillLlmUsageDeclaration[];          // Declared LLM usage purposes
  wasm: SkillWasmDefinition[];                   // WASM module declarations
  views: SkillViewDeclaration[];                 // UI view declarations
  tools: SkillToolDeclaration[];                 // Tool registrations
  lifecycleHooks: SkillLifecycleHook[];          // Declared lifecycle hooks
  sandbox: SkillSandboxRequirements;             // Sandbox configuration
  requiredMcpServers?: SkillRequiredMcpServer[]; // Required MCP servers
  requiredMcpTools?: SkillRequiredMcpTool[];     // Required MCP tools

  // Execution-model fields (all required-explicit in v2.0)
  supportedPlatforms: BridgePlatform[];          // Empty array = all platforms
  bridgeRequirement: 'never' | 'optional' | 'required';
  workspaceSupport: 'none' | 'optional' | 'required';
  workspaceSchemaVersion: string | null;         // null when workspaceSupport is 'none'
  longRunningSupport: 'none' | 'optional' | 'required';
  userInputSupport: boolean;
  artifactVersioningSupport: boolean;
  executionMode: 'declarative' | 'flow' | 'agentic';
  agenticConfig: SkillAgenticConfig;
}

interface SkillRequiredBinding {
  name: string;           // Binding name (e.g., 'api_key')
  scope: string;          // Binding scope (e.g., 'openai_api_key')
  description: string;    // What the binding is used for
  required: boolean;      // Whether the skill can function without this binding
  oauthProviderId?: string; // Links to an oauth entry
}

interface SkillPermission {
  kind: 'network' | 'storage' | 'vault' | 'conversation' | 'llm' | 'browser' | 'wasm' | 'filesystem';
  scope: string;          // e.g., 'https://api.example.com/*' for network
  description: string;
  browserPermissions?: BrowserPermissionKind[];
}

interface SkillAgenticConfig {
  enabled: boolean;                     // true for agentic skills, false otherwise
  requiresWorkspace: boolean;           // if true, workspaceSupport must be 'required'
  supportsBackgroundExecution: boolean;  // can run in background
  supportsRoleBasedExecution: boolean;   // switches between named roles
  maxStepsPerRun: number | null;        // hard step limit (runtime ceiling: 1000 if null)
  defaultStepBudget: number | null;     // soft step limit (auto-checkpoint)
}
```

### TrustMetadata

Trust is derived from the source repository, not from a central API.

```typescript
interface TrustMetadata {
  verified: boolean;              // Whether the author is verified (reserved for future use)
  repositoryStars: number | null; // GitHub stars for the source repository
  lastCommitAt: string | null;    // Last commit timestamp in the source repository
  isOfficial: boolean;            // Whether the skill comes from the official repository
  lastAuditedAt: string | null;   // Last security audit timestamp
  securityStatus: 'unaudited' | 'audited' | 'flagged';
}
```

> The repository-based trust model uses `repositoryStars`, `lastCommitAt`, and `isOfficial`. Central-API metrics (`installCount`, `rating`, `ratingCount`) have been removed.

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
| `update_available` | A newer version exists in the source repository. User can update or dismiss. | `installed` (after update) |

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
- Marketplace skills track both the local installed version and the latest version available in the source repository.

### Activation

1. Skill transitions from `ready` to `installed`.
2. If the skill has required bindings, user is prompted to configure them via the vault.
3. Once all required bindings are configured, skill transitions to `configured`.
4. The skill's summary (name + description + capabilities) is included in the planner context.

### Runtime Module Execution

Skills are TypeScript modules compiled to JavaScript via sucrase at install/validation time and executed in a browser sandbox (`new Function()` with controlled globals). The module exports an `execute(args, host)` function that receives:

- `args` — validated input conforming to `inputSchema`
- `host` — governed `SkillHostCapabilities` providing scoped access to platform services

#### Governed Host Capabilities

The `host` object exposes only what the skill's manifest declares:

| Capability | Interface | Purpose |
|---|---|---|
| `oauth` | `SkillHostOAuth` | OAuth 2.0 authorization, token retrieval with auto-refresh, refresh, auth status query |
| `vault` | `SkillHostVault` | Scoped secret retrieval from encrypted vault |
| `network` | `SkillHostNetwork` | HTTP requests restricted to declared URL patterns |
| `llm` | `SkillHostLLM` | In-skill LLM calls (model routing, token budget) |
| `storage` | `SkillHostStorage` | Skill-scoped key-value persistence |
| `events` | `SkillHostEvents` | Emit observable events to the runtime event bus |
| `tools` | `SkillHostTools` | Invoke other registered tools (model-facing primitive) |
| `wasm` | `SkillHostWASM` | Load and execute WASM modules (source-first model) |
| `log` | `SkillHostLog` | Structured logging |
| `workspace` | `SkillHostWorkspace` | Workspace CRUD, artifact management, approval ref attachment (see [SKILL_WORKSPACE.md](./SKILL_WORKSPACE.md)) |

Each capability is instantiated per-execution with the skill's ID and manifest, ensuring isolation. Secrets are resolved at execution time (vault must be unlocked). Execution is time-limited (configurable timeout, default 30 seconds). Results are returned to the runtime loop as observations.

#### OAuth Token Lifecycle

OAuth tokens are encrypted at rest using the vault's AES-GCM key (PBKDF2-derived) and stored in IndexedDB (`oauthTokens` table). Tokens survive page reload. The lifecycle:

1. `host.oauth.authorize(providerId)` — triggers browser OAuth popup, stores encrypted token
2. `host.oauth.getToken(providerId)` — returns access token; auto-refreshes if expired and refresh token exists
3. `host.oauth.refresh(providerId)` — explicit refresh via `grant_type=refresh_token` POST to `tokenUrl`
4. `host.oauth.authStatus(providerId)` — returns `'valid'`, `'expired_refreshable'`, `'expired'`, or `'none'`

Provider IDs are validated against the skill's manifest `oauthProviders` definition. Refresh token rotation is supported (preserves old refresh token when provider doesn't rotate).

### Import / Export

- **Export format**: JSON package containing manifest, module source, and metadata. Never includes secrets, bindings, or user configuration.
- **Repository artifact export**: Produces a folder-compatible structure (manifest.json + module.ts + docs.md) for contributing skills to a repository.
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
2. The skill is copied locally with `sourceType: 'local'`.
3. The forked copy can be freely modified.
4. The forked copy does not receive marketplace updates (it is independent).

---

## Marketplace Model

The marketplace is **repository-based**. The source of truth for available skills is the content and metadata of Git repositories, not a proprietary central API.

### Repository Sources

| Concept | Description |
|---|---|
| **Official repository** | `https://github.com/CristianBB/os-loop-skills` — the default source, always present, cannot be removed. |
| **Custom repositories** | Users can add third-party Git repository URLs as additional skill sources. |
| **Source management** | Each source can be enabled or disabled. Disabled sources are excluded from search. Sources are prioritized by `priority` (lower = higher priority). |

```typescript
type RepositorySourceKind = 'official' | 'custom';
type RepositoryTrustMode = 'full' | 'verified_only' | 'manual_review';

interface MarketplaceRepositorySource {
  readonly id: string;              // Unique identifier (e.g., 'official' for default)
  label: string;                    // Human-readable name
  kind: RepositorySourceKind;       // 'official' or 'custom'
  remoteUrl: string;                // e.g., "https://github.com/CristianBB/os-loop-skills"
  enabled: boolean;
  priority: number;                 // Sort order (0 = official, 100 = custom default)
  trustMode: RepositoryTrustMode;   // Trust policy for skills from this source
  isOfficial: boolean;              // Discriminant: true only for the official repository
  createdAt: IsoDateString;
  updatedAt: IsoDateString;
}
```

The official source has `kind: 'official'`, `isOfficial: true`, `priority: 0`, `trustMode: 'full'`. Custom sources default to `kind: 'custom'`, `isOfficial: false`, `priority: 100`, `trustMode: 'manual_review'`.

### Skill Repository Folder Structure

Each skill in a marketplace repository lives in its own folder with declarative artifacts:

```
skill-name/
  manifest.json         — package metadata + SkillManifest v2.0 fields (all execution-model fields required-explicit)
  module.ts             — TypeScript runtime module (compiled to JS in browser sandbox)
  docs.md               — optional user-facing documentation
  config-schema.json    — optional JSON Schema for user configuration
```

**No `package.json`. Skills are not npm packages.** They are source-first browser-executed artifacts. The `module.ts` file is compiled at install time using sucrase (TS→JS) and runs in a sandboxed `new Function()` context with governed host capabilities.

### Repository Provenance

Every marketplace skill reference carries provenance information identifying its source repository. Provenance is embedded directly in `MarketplaceRepositorySkillRef`:

```typescript
interface MarketplaceRepositorySkillRef {
  sourceRepositoryId: string;       // ID of the repository source
  sourceRepositoryLabel: string;    // Human-readable repository name
  sourceRepositoryUrl: string;      // Repository URL
  skillSlug: string;                // Unique slug within the repository
  folderPath: string;               // Path within the repository (e.g., "skills/web-search")
  version: string;                  // Semantic version
  title: string;                    // Human-readable skill name
  shortDescription: string;         // Brief description
  tags: string[];                   // Skill tags
  publisher: { name: string; url?: string };
  trust: {
    isOfficial: boolean;
    securityStatus: SecurityStatus;
    repositoryStars: number | null;
    lastCommitAt: IsoDateString | null;
  };
  compatibility: { status: CompatibilityStatus; warnings: string[] } | null;
  manifestResolved: boolean;
  declarativeArtifactResolved: boolean;
}
```

Provenance is preserved on `InstalledSkillRecord.sourceRepositoryId`/`sourceRepositoryUrl` and `SkillPackage.sourceRepositoryUrl`.

### Repository Adapter

All marketplace communication goes through a `MarketplaceRepositoryAdapter` interface (`src/lib/marketplace/marketplace-repository-adapter.ts`). The adapter operates against Git repository content:

- `listSkills(repoUrl)` — list all skill folders in a repository
- `getSkillManifest(repoUrl, skillSlug)` — read manifest.json from a skill folder
- `getSkillExecution(repoUrl, skillSlug)` — read module.ts source
- `getSkillDocs(repoUrl, skillSlug)` — read docs.md
- `fetchSkillArtifacts(repoUrl, skillSlug, version)` — download all artifacts for installation (manifest, module source, docs, config schema)
- `getRepositoryMetadata(repoUrl)` — fetch repository metadata (stars, last commit)

When no concrete adapter is configured, the system gracefully degrades: search returns empty results, and the resolution policy falls through to local skill generation.

---

## Marketplace Operations

### Multi-Source Search

- Search iterates over all enabled repository sources.
- Each source's skills are filtered by the query (name, description matching).
- Results are merged with repository provenance preserved on each entry.
- If a repository is unreachable, it is silently skipped (graceful degradation).
- Returns paginated results.

### Detail View

- Full manifest, version, author information, repository stars, last commit date.
- Compatibility check result for the current environment.
- Required bindings list (so the user can see what secrets are needed before installing).
- Official badge for skills from the official repository.

### Compatibility Check

- Validates that the current browser environment supports all `compatibilityRequirements` in the skill manifest.
- Checks that required browser APIs are available.
- Returns a compatibility report: `compatible`, `partially_compatible` (with warnings), or `incompatible` (with reasons).

### Install

1. Fetch skill artifacts from the source repository via the repository adapter.
2. Run compatibility check — reject if incompatible.
3. Build trust report from repository metadata (stars, last commit, official flag).
4. Require explicit approval for declared permissions, required bindings, and configuration.
5. Create `SkillPackage` with `sourceType: 'marketplace'` and `sourceRepositoryUrl`.
6. Create `InstalledSkillRecord` with `sourceRepositoryId`, `sourceRepositoryUrl`, and `skillSlug` for tracking.
7. Register in `SkillRegistry` — skill is now available for runtime use.

### Update

1. Check installed marketplace skills against their source repositories.
2. For each skill with a `sourceRepositoryUrl`, fetch the latest version from the repository.
3. If a newer version exists: set state to `update_available`.
4. User approves the update.
5. Download new version, validate, replace module source and manifest (preserving user configuration and bindings).

### Fork to Local

See "Forked Marketplace Skills" above.

### Export as Repository Artifact

- Local skills can be exported as repository-compatible artifact structures (manifest.json + module.ts + docs.md).
- This format can be directly contributed to a marketplace repository.
- Private skills cannot be exported.

---

## Resolution Policy (Locked)

When the agent needs a capability that it does not currently have:

1. **Check installed skills first**. Search by capability match among all skills in `installed` or `configured` state.
2. **Search marketplace second**. If no installed skill matches, query enabled repository sources.
3. **Generate a local skill last**. If no marketplace result is suitable, attempt to generate a new local skill.

This order is **mandatory** and **not configurable**. It enforces reuse over generation and community trust over ad-hoc creation.

---

## Services

| Service | File | Purpose |
|---|---|---|
| `MarketplaceRepositoryAdapter` | `src/lib/marketplace/marketplace-repository-adapter.ts` | Interface for repository-based marketplace operations |
| `MarketplaceService` | `src/lib/marketplace/marketplace-service.ts` | Core marketplace operations (search/install/update/fork/export) |
| `MarketplaceHandler` | `src/lib/marketplace/marketplace-handler.ts` | Runtime tool handler integration |
| `RepositorySourceManager` | `src/lib/marketplace/repository-source-manager.ts` | CRUD for marketplace repository sources |


---

## Database Tables

| Table | Primary Key | Purpose |
|---|---|---|
| `skillPackages` | `id` | All skills including drafts (indexed by `lifecycleState`, `sourceRepositoryUrl`) |
| `installedSkillRecords` | `skillId` | Marketplace install tracking (includes `sourceRepositoryId`, `sourceRepositoryUrl`, `skillSlug`) |
| `skillUpdateRecords` | `id` | Skill version update records (includes `sourceRepositoryId`, `sourceRepositoryUrl`) |
| `marketplaceCachedMeta` | `[sourceRepositoryId+skillSlug]` | Cached marketplace metadata (`MarketplaceRepositorySkillRef`) |
| `repositorySources` | `id` | Marketplace repository sources (`MarketplaceRepositorySource`) |
| `skillWorkspaces` | `id` | Skill workspace instances (indexed by `skillId`, `status`, `name`) |
| `skillWorkspaceArtifacts` | `id` | Workspace artifacts (indexed by `workspaceId`, `skillId`, `status`) |
| `skillWorkspaceApprovalRefs` | `id` | Workspace-to-approval linkage (indexed by `workspaceId`, `approvalId`) |
