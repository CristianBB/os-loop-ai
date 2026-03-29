# OS Loop AI

A persistent agent operating system running in the browser.

OS Loop AI is not a chatbot wrapper. It is an agent with persistent identity, long-term memory, autonomous skills, and a continuous relationship with the user across sessions. The runtime executes entirely in the browser. Remote services — sync, marketplace, accounts — are optional add-ons that the user can enable, not baseline dependencies.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 15 (App Router) |
| Language | TypeScript (strict mode) |
| UI | Tailwind CSS + shadcn/ui |
| State Management | Zustand |
| Local Database | IndexedDB via Dexie |
| Embeddings | @xenova/transformers (Xenova/all-MiniLM-L6-v2, 384 dimensions) |
| Vector Search | Web Worker + cosine similarity |
| Vault | Web Crypto API (PBKDF2 + AES-GCM) |
| LLM Providers | OpenAI, Gemini, Claude/Anthropic (behind internal interfaces) |
| Remote (optional) | Next.js API routes + Supabase |
| Unit / Integration Tests | Vitest + React Testing Library + MSW |
| E2E Tests | Playwright |

---

## Getting Started

```bash
git clone <repo-url>
cd os-loop-ai
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_DEFAULT_PROVIDER` | No | Default LLM provider (`openai`, `gemini`, or `claude`). Defaults to `openai`. |
| `NEXT_PUBLIC_APP_URL` | No | Application URL. Defaults to `http://localhost:3000`. |
| `NEXTAUTH_SECRET` | No* | NextAuth.js secret. Required only if sync/auth is enabled. |
| `NEXTAUTH_URL` | No* | NextAuth.js URL. Required only if sync/auth is enabled. |
| `SUPABASE_URL` | No* | Supabase project URL. Required only if sync is enabled. |
| `SUPABASE_SERVICE_ROLE_KEY` | No* | Supabase service role key. Required only if sync is enabled. |
| `GOOGLE_CLIENT_ID` | No* | Google OAuth client ID. Required only if Google auth is enabled. |
| `GOOGLE_CLIENT_SECRET` | No* | Google OAuth client secret. Required only if Google auth is enabled. |
| `GITHUB_CLIENT_ID` | No* | GitHub OAuth client ID. Required only if GitHub auth is enabled. |
| `GITHUB_CLIENT_SECRET` | No* | GitHub OAuth client secret. Required only if GitHub auth is enabled. |

\* Required only when optional remote features are enabled.

**Note**: LLM API keys (OpenAI, Gemini, Claude) are stored in the browser-local encrypted vault, not in environment variables.

---

## Development Commands

| Command | Description |
|---|---|
| `npm run dev` | Start Next.js development server |
| `npm run build` | Production build |
| `npm run start` | Start production server |
| `npm run test` | Run all unit/integration tests (Vitest) |
| `npm run test:watch` | Run tests in watch mode |
| `npm run test:coverage` | Run tests with coverage report |
| `npm run test:e2e` | Run Playwright end-to-end tests |
| `npm run lint` | Lint with ESLint (via Next.js) |
| `npm run format` | Format with Prettier |
| `npm run format:check` | Check formatting without writing |
| `npm run type-check` | TypeScript type checking |

---

## Architecture Documentation

Detailed architecture documents are in [`docs/architecture/`](./docs/architecture/):

| Document | Description |
|---|---|
| [SOURCE_OF_TRUTH.md](./docs/architecture/SOURCE_OF_TRUTH.md) | Master reference. Product identity, agent documents, locked decisions. |
| [DECISIONS.md](./docs/architecture/DECISIONS.md) | 17 locked architecture decision records with rationale. |
| [REPOSITORY_STRUCTURE.md](./docs/architecture/REPOSITORY_STRUCTURE.md) | Canonical directory layout and file naming conventions. |
| [RUNTIME_FLOW.md](./docs/architecture/RUNTIME_FLOW.md) | Agent runtime loop, tool-based execution model, provider interfaces, planner context. |
| [CONVERSATIONS_AND_MEMORY.md](./docs/architecture/CONVERSATIONS_AND_MEMORY.md) | Conversation entities, compaction rules, memory model, retrieval. |
| [SKILLS_AND_MARKETPLACE.md](./docs/architecture/SKILLS_AND_MARKETPLACE.md) | Skill lifecycle, marketplace operations, resolution policy. |
| [VAULT_AND_BINDINGS.md](./docs/architecture/VAULT_AND_BINDINGS.md) | Secret encryption, binding model, security rules. |
| [SYNC_AND_REMOTE_SERVICES.md](./docs/architecture/SYNC_AND_REMOTE_SERVICES.md) | Optional sync, Supabase integration, local-only guarantees. |
| [STREAMING_AND_OBSERVABILITY.md](./docs/architecture/STREAMING_AND_OBSERVABILITY.md) | 92 runtime event types, UI state machine, thinking safety rules. |
| [SKILL_WORKSPACE.md](./docs/architecture/SKILL_WORKSPACE.md) | Skill workspace model, lifecycle, persistence, and tool integration. |
| [BRIDGE_SYSTEM_CAPABILITIES.md](./docs/architecture/BRIDGE_SYSTEM_CAPABILITIES.md) | Bridge system_info, system_tools, and install recipe capabilities, approval flow, recipe resolution, OS detection fallback. |
| [osloop-bridge-contract.md](./docs/osloop-bridge-contract.md) | OS Loop Bridge protocol specification (discovery, session, HTTP, WebSocket). |

---

## Chat Flow

The chat product is the primary user-facing experience. All state flows through a Zustand store that bridges the domain services to React components.

### Multi-Chat UX

1. **Create** — Click "New Chat" in the sidebar. A new `ConversationSession` is persisted to IndexedDB, activated immediately, and the composer is ready.
2. **Switch** — Click any conversation in the sidebar. Messages and checkpoints are loaded from the database.
3. **Rename** — Hover a conversation item and click the pencil icon. Inline editing saves on Enter/blur with `titleSource: 'manual'`. First messages in untitled chats may later update the title via the title service.
4. **Archive** — Hover a conversation item and click the archive icon. The session status changes to `'archived'` and it disappears from the active list.

### Sending a Message

```
User types → Composer → sendMessage(text) → persistUserMessage() → store.messages updated
                                           → store.runStatus = 'running'
                                           → store.activeEvents = [] (clear previous activity)
                                           → store.pendingAssistantText = '' (clear stale text)
                                           → ChatRuntimeRunner.run({ sessionId, userMessage })
                                           → executeRun(...) in browser runtime
                                           → LLM.generateResponseStream() streams text + tool calls
                                           → respond content emits real-time delta events
                                           → event bus emits events
                                           → useRuntimeEvents hook → store mutations
                                           → components re-render
```

### State Architecture

| Store Field | Purpose |
|---|---|
| `sessions` | Active conversation list from IndexedDB |
| `activeSessionId` | Currently selected chat |
| `messages` | Messages for the active session |
| `pendingAssistantText` | Accumulated delta text during streaming |
| `runStatus` | `idle` / `running` / `completed` / `failed` |
| `runError` | Error string when `runStatus === 'failed'` |
| `activeRunId` | Current runtime execution run ID |
| `runSessionById` | Run-to-session map used to scope event handling |
| `activeEvents` | Live structured events for the inspector panel |

Components never call repositories directly. All DB access goes through store actions which call the existing session-service and message-service functions.

### Runtime Event Rendering Model

The runtime emits typed internal events (defined in `src/types/events.ts`). The `useRuntimeEvents` hook subscribes to the `RuntimeEventBus`, scopes events to the active session/run, and translates matching events into store mutations.

Events map to 6 visual activity states in the UI:

| Visual State | Event Types | Rendering |
|---|---|---|
| **Thinking** | `thinking.started`, `thinking.updated`, `thinking.completed` | Pulsing blue dot + summary text |
| **Tool Execution** | `tool.started`, `tool.progress`, `tool.completed`, `tool.failed` | Wrench icon + tool name + args/result |
| **Skill Execution** | `skill.started`, `skill.progress`, `skill.completed`, `skill.failed` | Zap icon + skill name + progress |
| **Marketplace Activity** | `marketplace.search.started`, `marketplace.search.completed`, `skill.install.*`, `skill.generate.*` | Search icon + query / download progress |
| **Approval Waiting** | `approval.requested`, `approval.resolved` | Shield icon + action + approve/deny options |
| **Assistant Response** | `assistant.message.started`, `assistant.message.delta`, `assistant.message.completed` | Typing indicator (bouncing dots) → streaming text with cursor → final message |

Key behaviors:
- `sendMessage` immediately clears `activeEvents` and `pendingAssistantText`, ensuring previous activity disappears when the user sends a new message
- `run.created` registers `runId -> sessionId`; only active-session runs become the active UI run
- non-active-session and non-active-run events are ignored by chat UI state
- `assistant.message.delta` events are **streamed in real-time from the LLM** via `generateResponseStream`, appending progressively to `pendingAssistantText` in the chat view but **excluded from the Activity panel** to avoid duplicating content
- `run.completed` / `assistant.message.completed` finalize pending state, reload active history from DB, and allow auto-title updates for untitled chats
- `run.failed` sets the error state without corrupting message history
- Tool/skill/marketplace/approval events are rendered as distinct activity cards in the inspector panel, not flattened into text bubbles
- The agent loop supports up to 50 iterations (configurable) before failing with max iterations exceeded

### Runtime Runner

Chat submission is wired through `ChatRuntimeRunner`, which invokes the real local runtime engine (`executeRun`) with Dexie-backed repositories and the internal event bus. On each run, the runner resolves the configured LLM provider (OpenAI, Claude, or Gemini) from agent settings and the encrypted vault. If no provider is configured or the vault is locked, it falls back to a local echo provider. Provider resolution happens per-run so that settings and API key changes take effect immediately without restarting the app.

All runtime tool handlers are wired to real service implementations:

- **Skill generation** (`skill_generate_local`): Uses the LLM to generate real TypeScript skill modules from natural-language descriptions. The generation service (`skill-generation-service.ts`) builds a structured prompt with concrete examples (simple, OAuth+network+LLM, LLM-only) using a two-section delimited response format (`---SKILL_META---` / `---SKILL_MODULE---` / `---END_SKILL---`) that separates JSON metadata from raw TypeScript code to avoid JSON-escaping issues. The parser tries the delimited format first, then falls back to direct JSON, markdown fences, and brace-matching. A `validateParsedOutput()` function checks manifest sub-types (OAuth, llmUsage, permissions, networkRules) before draft creation. **OAuth Provider Resolution**: After LLM parse, incomplete OAuth entries are enriched from a well-known provider registry (`oauth-provider-resolution-service.ts`) covering 15 providers (Google, GitHub, Microsoft, Slack, Spotify, Dropbox, Twitter/X, Discord, Facebook, LinkedIn, Notion, Atlassian, Zoom, Stripe, Twitch). If the LLM only provides a `providerId`, the registry fills authorizationUrl, tokenUrl, scopes, PKCE, and binding defaults. For unknown providers, the service returns a `needs_user_input` response with human-readable questions instead of failing. **Smart retry**: Non-OAuth validation errors trigger an LLM retry; OAuth gaps are converted to user clarification. The tool response contract is `success | needs_user_input | error`. The `generateSkillWithContext()` function allows re-generation after the user provides missing OAuth data. The generated skill is persisted as a draft via `skill-authoring-service` and auto-activated via `skill-lifecycle-service`, appearing immediately in the Skills page and SkillRegistry.
- **Skill update** (`skill_update_local`): Re-generates skill steps via LLM using the current definition plus requested changes, creates a new activated package, and disables the old one.
- **Skill execution** (`skill_execute`): Runs skill modules through the sandboxed `executeSkillModule` engine with host capabilities, timeout, event emissions, and duration tracking.
- **Approval requests** (`request_approval`): Persists approval requests to the database and emits `approval.created` events via the existing `approval-workflow-service`.
- **Conversation compaction** (`conversation_compact`): Runs the full `runCompaction` flow from `compaction-service`, creating checkpoint summaries from older messages.
- **Duration tracking**: Tool execution and run completion events now report real `performance.now()` durations instead of zero.

### App Layout

The `AppLayout` component (in `src/components/layout/app-layout.tsx`) wraps every route with `OnboardingGuard` + a 2-column grid: sidebar (260px) + main content. The sidebar is visible on all pages. The inspector panel is only rendered on the home/chat page.

```
┌────────────────┬──────────────────────────────────────┐
│   Left Sidebar │   Route Content                      │
│   260px        │   flex-1                             │
│                │                                      │
│  [New Chat]    │  / → ChatView + InspectorPanel       │
│  ConvList      │  /skills → SkillsLayout              │
│   ConvItem     │  /settings → SettingsView (10 tabs)  │
│   ...          │  /memory → MemoryView (filter/search)│
│  ─────────     │  /vault → VaultView (CRUD + edit)    │
│  Inbox         │  /approvals → ApprovalsPage          │
│  Studio        │  /studio → StudioListPage            │
│  Skills        │  /studio/[id] → StudioDetailPage     │
│  Workspaces    │  /history → HistoryView              │
│  Approvals     │  /scheduler → SchedulerView          │
│  Memory        │                                      │
│  Vault         │                                      │
│  History       │                                      │
│  Scheduler     │                                      │
│  Settings      │                                      │
└────────────────┴──────────────────────────────────────┘
```

---

## Project Structure

```
os-loop-ai/
├── docs/architecture/        # Locked architecture documentation
├── e2e/                      # Playwright end-to-end tests
│   ├── helpers/              # IndexedDB seeding, SSE response builders
│   ├── app.spec.ts           # Application shell smoke tests
│   └── run-recovery.spec.ts  # Run runtime & recovery E2E (navigation, reload, retry, resume)
├── public/                   # Static assets
├── src/
│   ├── app/                  # Next.js App Router (layout, /, /skills, /studio, /settings, /memory, /vault, /approvals, /history, /scheduler)
│   ├── components/
│   │   ├── chat/             # Chat product UI (sidebar, messages, composer, activity)
│   │   ├── layout/           # App layout, sidebar, workspace, inspector, providers
│   │   ├── memory/           # Memory browser UI (view, card, list)
│   │   ├── vault/            # Vault management UI (secrets CRUD, bindings, add/edit dialogs)
│   │   ├── primitives/       # Loading, empty state, error boundary
│   │   ├── studio/            # Dedicated Product Studio UI (phase timeline, gate decisions, artifacts, run sidebar)
│   │   ├── skills/           # Skills UI (list, editor, validation, execution, marketplace)
│   │   └── ui/               # shadcn/ui primitives (button, skeleton)
│   ├── hooks/                # React hooks (useRuntimeEvents)
│   ├── lib/                  # Domain logic modules
│   │   ├── agent/            # Agent persistent documents
│   │   ├── contracts/        # Shared interfaces and types
│   │   ├── conversations/    # Conversation management
│   │   ├── db/               # Dexie database, schema, repositories, transactions
│   │   ├── events/           # Internal event bus
│   │   ├── marketplace/      # Marketplace service and repository adapter
│   │   ├── memory/           # Memory subsystem
│   │   ├── observability/    # Logging and tracing
│   │   ├── providers/        # LLM provider adapters (OpenAI, Gemini, Claude)
│   │   ├── runtime/          # Agent runtime loop
│   │   ├── scheduler/        # Task scheduling
│   │   ├── skills/           # Skill lifecycle
│   │   ├── storage/          # Storage abstractions
│   │   ├── sync/             # Optional sync
│   │   ├── tools/            # Tool system (registry, executor, built-in tools)
│   │   ├── ui/               # UI utilities (cn)
│   │   ├── vault/            # Vault encryption
│   │   └── workers/          # Web Worker entry points
│   ├── stores/               # Zustand stores (chat, skill, settings, memory, vault, approval, scheduler, observability, onboarding)
│   └── types/                # Shared type contracts (source of truth)
│       ├── common.ts         # Branded primitives (IsoDateString, UUIDv7)
│       ├── agent.ts          # 8 agent persistent document types
│       ├── conversation.ts   # Session, message, content blocks, compaction
│       ├── runtime.ts        # AgentRun, AgentRunStep, PlannerContext
│       ├── events.ts         # 92 runtime event types (discriminated union)
│       ├── tool.ts           # Tool manifest, execution, permissions
│       ├── skill.ts          # SkillPackage, SkillManifest, lifecycle
│       ├── memory.ts         # MemoryEntry, search, extraction
│       ├── marketplace.ts    # Marketplace refs, trust, install plans
│       ├── voice.ts          # Voice session and transcript types
│       ├── scheduler.ts      # Scheduled tasks and retry policies
│       ├── sync.ts           # Sync operations and merge policies
│       ├── providers.ts      # LLM/embedding/voice provider interfaces
│       ├── vault.ts          # Encrypted secrets and credential bindings
│       ├── approvals.ts      # Approval requests and decisions
│       ├── observability.ts  # Replay, event log, step inspection
│       └── index.ts          # Barrel re-export (import from @/types)
├── tests/                    # Vitest unit/integration tests
├── next.config.ts
├── vitest.config.ts
├── playwright.config.ts
├── tailwind.config.ts (v4 via postcss)
├── tsconfig.json
└── package.json
```

---

## Type Contracts

All shared type definitions live in `src/types/` — this is the **single source of truth** for domain shapes. Every module (stores, lib, components, tests) imports from `@/types`.

### Usage

```typescript
import type { ConversationSession, AgentRun, RuntimeEvent } from '@/types';
```

Or import from a specific contract file:

```typescript
import type { AgentRun } from '@/types/runtime';
```

### Rules for Avoiding Type Drift

1. **Never define domain shapes outside `src/types/`**. If you need a new type, add it to the appropriate contract file.
2. **Import from `@/types`** (barrel) or `@/types/<group>` (direct). Never copy-paste type definitions.
3. **Discriminated unions use `type` as the discriminant field**. All switch statements must be exhaustive (use `assertNever` pattern).
4. **Branded types** (`IsoDateString`, `UUIDv7`) enforce semantic correctness at compile time. Cast with `as IsoDateString`.
5. **Provider interfaces** (with methods) are `interface`. Pure data shapes are `interface` or `type`.
6. **Runtime validation** (Zod schemas) belongs in `src/lib/contracts/`, not in `src/types/`. Types are compile-time only.

### Contract Groups

| Group | File | Key Types |
|---|---|---|
| Common | `common.ts` | `IsoDateString`, `UUIDv7`, `Timestamped`, `Versioned` |
| Agent | `agent.ts` | 8 agent documents + `AgentDocument` union |
| Conversations | `conversation.ts` | Session, Message, ContentBlock (6 variants), Checkpoint |
| Runtime | `runtime.ts` | `AgentRun`, `AgentRunStep`, `PlannerContext` |
| Events | `events.ts` | 90 `RuntimeEvent` types with `RuntimeEventPayloadMap` |
| Tools | `tool.ts` | Manifest, execution, permissions |
| Skills | `skill.ts`, `skill-manifest.ts`, `skill-version.ts` | SkillDefinition, SkillVersion, SkillInstance, SkillPackage (legacy), SkillManifest v2.0 (execution-model fields required-explicit) |
| Memory | `memory.ts` | Entry, search, extraction |
| Marketplace | `marketplace.ts`, `marketplace-repository.ts` | Repository sources, skill refs, trust, compatibility, install plans |
| Voice | `voice.ts` | Session, transcript, output chunks |
| Scheduler | `scheduler.ts` | Tasks, schedules, retry policies |
| Sync | `sync.ts` | Operations, devices, merge policies |
| Providers | `providers.ts` | LlmProvider, NormalizedMessage, ToolDefinition, LlmResponse, LlmResponseChunk, voice/embedding interfaces |
| Vault | `vault.ts` | Encrypted secrets, credential bindings |
| Approvals | `approvals.ts` | Requests and decision records |
| Observability | `observability.ts` | Replay, event log, step inspection |

---

## Local Database

All structured persistence uses IndexedDB via Dexie. The database initializes locally in the browser with no remote dependency.

### Initialization

```typescript
import { getDatabase } from '@/lib/db';

const db = getDatabase(); // singleton, opens 'os-loop-ai' database
```

### Schema (v10 — 40 tables)

| Table | Primary Key | Purpose |
|-------|-------------|---------|
| `agentDocuments` | `id` | 8 agent persistent document types |
| `conversationSessions` | `id` | Chat sessions |
| `conversationMessages` | `id` | Messages within sessions |
| `checkpointSummaries` | `id` | Compaction checkpoint summaries |
| `memoryEntries` | `id` | Long-term memory with Float32Array embeddings |
| `agentRuns` | `id` | Agent runtime execution runs |
| `agentRunSteps` | `id` | Individual steps within runs |
| `runtimeEventLogs` | `id` | Persisted runtime events |
| `skillPackages` | `id` | All skills including drafts (indexed by `lifecycleState`, `sourceRepositoryUrl`) |
| `installedSkillRecords` | `skillId` | Marketplace install tracking (`sourceRepositoryId`, `sourceRepositoryUrl`, `skillSlug`) |
| `skillUpdateRecords` | `id` | Skill version update records (indexed by `sourceRepositoryId`) |
| `marketplaceCachedMeta` | `[sourceRepositoryId+skillSlug]` | Cached marketplace metadata with repository provenance |
| `repositorySources` | `id` | Marketplace repository source configuration (official + custom) |
| `secretRecords` | `id` | Encrypted secrets (ArrayBuffer + Uint8Array) |
| `credentialBindings` | `id` | Secret-to-tool/skill/mcp_server bindings |
| `approvalRequests` | `id` | Pending approval requests |
| `approvalDecisions` | `id` | Resolved approval decisions |
| `scheduledTasks` | `id` | Scheduled task definitions |
| `scheduledRuns` | `id` | Scheduled task execution records |
| `syncOperations` | `id` | Sync operation tracking |
| `deviceRecords` | `id` | Device registration for sync |
| `voiceSessions` | `id` | Voice interaction sessions |
| `agentChangeLogs` | `id` | Agent document change audit trail |
| `syncChangeRecords` | `id` | Change tracking for optional sync |
| `oauthTokens` | `id` | OAuth token storage per skill/provider |
| `runCheckpoints` | `id` | Runtime run checkpoint state |
| `skillDefinitions` | `id` | Skill family identity definitions |
| `skillVersions` | `id` | Immutable skill version snapshots |
| `skillInstances` | `id` | Configured skill installations |
| `secretBindings` | `id` | Instance-scoped secret bindings |
| `skillNormalizationAudits` | `id` | Skill normalization audit trail |
| `filesystemHandles` | `id` | File System Access API handle storage (structured clone) |
| `mcpServerConfigs` | `id` | MCP server connection configurations |
| `mcpCapabilityCache` | `id` | Cached MCP server capabilities (tools, resources, prompts) |
| `mcpServerExposureConfigs` | `id` | MCP server exposure configuration |
| `commandWhitelistEntries` | `id` | Command whitelist entries |
| `skillWorkspaces` | `id` | Persistent stateful workspaces associated with skills |
| `skillWorkspaceArtifacts` | `id` | Structured artifacts produced within skill workspaces |
| `skillWorkspaceApprovalRefs` | `id` | Links skill workspaces to approval requests |

### Repository Pattern

All database access goes through repository interfaces (`@/lib/db/repositories/interfaces`) with Dexie implementations. Domain code depends on interfaces, not on Dexie directly.

```typescript
import { DexieAgentDocumentRepository } from '@/lib/db';
import { getDatabase } from '@/lib/db';

const db = getDatabase();
const repo = new DexieAgentDocumentRepository(db.agentDocuments);
const docs = await repo.getByDocumentType('agent_profile');
```

### Blob-Safe Storage

IndexedDB structured clone preserves typed arrays natively:
- `MemoryEntry.embedding` — `Float32Array` (384 dimensions)
- `SecretRecord.encryptedValue` — `ArrayBuffer`
- `SecretRecord.iv` — `Uint8Array`

### Transactions

Atomic multi-table operations are available via `@/lib/db/transactions`:
- `createSessionWithMessage` — session + initial message
- `completeRunWithStep` — update run status + add final step
- `installSkillFromRepository` — skill package + install record (with `sourceRepositoryId`, `skillSlug`)

### Repository Source Persistence

Marketplace repository source configuration is persisted locally in the `repositorySources` table. This is browser-local and authoritative — no remote service is needed.

- **Official source seeding**: On first database creation (or upgrade to v9+), the official repository source (`https://github.com/os-loop-ai/marketplace`) is automatically seeded. If it is missing after migration, it is re-seeded.
- **Custom sources**: Users can add third-party repository URLs. Custom sources default to `trustMode: 'manual_review'` and `priority: 100`.
- **Enable/disable**: Each source can be toggled. Disabled sources are excluded from marketplace search.
- **Remove**: Custom sources can be removed. Official source cannot. Removing a repository source does not affect already-installed skills — `InstalledSkillRecord` entries remain intact with their original `sourceRepositoryId`.
- **Survives reloads**: All configuration is persisted in IndexedDB and survives page reloads and browser restarts.

### Migrations & Data Evolution

| Version | Migration | Description |
|---------|-----------|-------------|
| 2 | `MIGRATIONS[2]` | Adds `agentId` to sessions, restructures messages and checkpoints |
| 3 | `MIGRATIONS[3]` | Adds `agentId` to memory entries |
| 4 | `MIGRATIONS[4]` | Enriches skill drafts and packages with version, authorship, config |
| 9 | `MIGRATIONS[9]` | Creates `repositorySources` table, seeds official source, adds `sourceRepositoryUrl` to skill records |
| 10 | `MIGRATIONS[10]` | Full repository model transformation (see below) |
| 11 | `MIGRATIONS[11]` | Backfills `forkedFrom: null` on existing skill drafts for fork origin tracking |

**Migration 10 details:**
- **Repository sources**: Renames `url` → `remoteUrl`, `name` → `label`, `official` → `isOfficial`, `addedAt` → `createdAt`. Adds `id`, `kind`, `trustMode`, `priority` fields. Re-seeds official source if missing.
- **Installed skill records**: Migrates `marketplaceId` → `skillSlug` (extracts last path segment for scoped names like `@scope/name` → `name`). Maps records to `sourceRepositoryId` based on `sourceRepositoryUrl`.
- **Skill packages**: Removes deprecated trust fields (`installCount`, `rating`, `ratingCount`). Normalizes `official` → `isOfficial`. Adds `repositoryStars` and `lastCommitAt` defaults. Removes `marketplaceId`.
- **Safety**: Old central-API records (keyed by `marketplaceId`) and old npm-style records (scoped `@scope/package` format) are transparently migrated without data loss.

---

## Agent Bootstrap & Document Persistence

The agent is a real persisted runtime entity. On first browser startup with no pre-existing state, the system creates a default local agent from a bootstrap definition and seeds all 8 persistent document groups into IndexedDB.

### Agent Document Groups

| Document | Purpose |
|---|---|
| `AgentProfile` | Public-facing name, avatar, bio, display preferences |
| `IdentityDefinition` | Core identity traits, role definition, behavioral anchors |
| `SoulDefinition` | Principles, values, ethical boundaries, tone, personality |
| `UserModel` | Accumulated understanding of the user (starts empty) |
| `PolicySet` | Rules governing agent behavior (thresholds, approvals, limits) |
| `AgentSettings` | Runtime configuration (provider, model, temperature, compaction) |
| `BootDefinition` | System prompt preamble, mandatory context, startup behaviors |
| `BootstrapDefinition` | First-run initialization definition (tracks completion) |

### Bootstrap Lifecycle

1. **Check**: On startup, the system checks if agent documents exist in IndexedDB.
2. **Seed**: If no documents exist (fresh install), `seedAgent()` creates all 8 documents from `createDefaultBootstrapDocuments()` and marks the `BootstrapDefinition` as completed.
3. **Idempotent**: If documents already exist, the bootstrap is a no-op.

```typescript
import { seedAgent, createDefaultBootstrapDocuments, generateId, now } from '@/lib/agent';

const docs = createDefaultBootstrapDocuments(generateId, now);
const result = await seedAgent(repo, docs);
// result.seeded === true on first run, false on subsequent runs
```

### Boot Lifecycle

After bootstrap, the boot runner executes ordered boot steps with graceful error isolation:

| Order | Step | Description |
|---|---|---|
| 1 | `load_documents` | Verifies agent documents exist in the database |
| 2 | `reconcile_core_documents` | Upgrades core-managed document fields to latest defaults (see below) |
| 3 | `hydrate_memory` | Loads memory entries (future phase) |
| 4 | `initialize_registries` | Sets up skill/tool registries (future phase) |
| 5 | `reconcile_scheduler` | Checks scheduled tasks (future phase) |
| 6 | `prepare_sync_state` | Initializes sync state if enabled (future phase) |

Steps execute sequentially. A failing step logs its error but does not block remaining steps. The boot result reports `completed`, `partial`, or `failed` status.

### Core Document Reconciliation

Existing workspaces automatically receive core improvements on boot without losing user personalization.

**How it works:**

- A `CORE_TEMPLATE_VERSION` constant (in `src/lib/agent/defaults/core-template-version.ts`) tracks the current version of core document defaults. Bump this integer when changing any core-managed default.
- `BootstrapDefinition.coreTemplateVersion` records the version last applied to a workspace.
- On boot, `reconcileCoreDocuments()` compares stored vs current version. If stale, it applies per-document merge rules.

**Ownership rules:**

| Document | Core-managed (always reconciled) | User-managed (preserved if version > 1) |
|---|---|---|
| `BootDefinition` | All fields | — |
| `BootstrapDefinition` | `defaultSkillInstallation` | `completed`, `completedAt`, `onboardingFlow` |
| `IdentityDefinition` | `roleDefinition` | `traits`, `behavioralAnchors` |
| `SoulDefinition` | `principles`, `values`, `ethicalBoundaries` | `toneGuidelines`, `personalityConstraints` |
| `PolicySet` | `memoryAcceptanceThresholds.default` | All other keys |
| `AgentSettings` | `compactionThresholds`, `defaultModelPerProvider` | Provider, model, temperature, language, UI prefs |
| `AgentProfile` | `name`, `bio` (only if version === 1) | All fields (if version > 1) |
| `UserModel` | — | All fields (never reconciled) |

A document with `version > 1` means the user or agent has modified it — user-managed fields are preserved. Core-managed fields (like `roleDefinition`, `principles`) are always updated to the latest defaults regardless of document version.

```typescript
import { runBoot, DEFAULT_BOOT_STEPS } from '@/lib/agent';

const result = await runBoot(DEFAULT_BOOT_STEPS, { agentDocumentRepo: repo });
// result.status === 'completed' | 'partial' | 'failed'
// result.steps — per-step status with durationMs
```

### Document Read/Update

Documents can be read by type and updated with automatic version bumping:

```typescript
import { getDocumentByType, updateDocument } from '@/lib/agent';

const profile = await getDocumentByType(repo, 'agent_profile');
const updated = await updateDocument(repo, profile.id, { name: 'New Name' });
// updated.version === profile.version + 1
// updated.updatedAt is refreshed
// updated.id, documentType, createdAt are preserved
```

### Agent State Bundle

Load all 8 documents as a single typed bundle:

```typescript
import { loadAgentStateBundle } from '@/lib/agent';

const bundle = await loadAgentStateBundle(repo);
// bundle.profile, bundle.identity, bundle.soul, etc. — each T | null
```

### Reset Flow

Clear all agent documents and re-seed from defaults:

```typescript
import { resetAgent, createDefaultBootstrapDocuments, generateId, now } from '@/lib/agent';

const freshDocs = createDefaultBootstrapDocuments(generateId, now);
await resetAgent(repo, freshDocs);
// All documents restored to defaults, bootstrap marked completed
```

---

## First-Run Onboarding

When a user visits OS Loop AI for the first time (no local environment exists), the app guides them through a polished onboarding flow entirely in the browser. The experience is designed to feel premium, intentional, and memorable.

### Onboarding State Machine

```
not_started → environment_initializing → environment_ready → provider_configured → onboarding_complete
```

| Stage | What happens | UI |
|---|---|---|
| `not_started` | No agent documents in IndexedDB | Welcome screen with privacy badges and "Initialize Workspace" CTA |
| `environment_initializing` | Bootstrap running step-by-step | Progress screen with ASCII bot assembly animation, progress bar, and phase labels |
| `environment_ready` | Local env ready, no provider key yet | Provider selection screen with security reassurance |
| `provider_configured` | API key validated and saved | First chat transition with ASCII bot ready state |
| `onboarding_complete` | First chat created, personalization started | Normal app shell |

### Visual Experience

- **Welcome screen**: Monospace "OS" logomark, product subtitle ("Your local-first AI workspace"), privacy feature badges (Local-first, Private by default, Your API keys), entrance animations with reduced-motion support.
- **ASCII bot assembly**: A box-drawing character bot that evolves across 5 frames as bootstrap progresses — from empty shell to smiling face. Wrapped in a glowing container with smooth frame transitions.
- **Progress system**: Phase labels (e.g., "Initializing core systems", "Establishing identity"), a horizontal progress bar with aria support, and step-by-step list with animated checkmarks.
- **Completion state**: When all bootstrap steps finish, a success indicator appears with a "Continue" button. The user must click Continue to proceed to provider setup — this avoids the completed state flashing away before the user can see it.
- **Multilingual support**: All UI copy is localized into 8 languages (EN, ES, FR, DE, PT, JA, ZH, KO) with automatic browser language detection.

### Local Environment Initialization

The bootstrap prepares the complete local environment in 11 steps:
1. Setting up local storage (seeds 8 agent documents)
2. Establishing agent identity
3. Loading personality model
4. Personalizing your experience
5. Detecting language preferences
6. Securing your private vault (PBKDF2 + AES-GCM)
7. Initializing memory systems
8. Loading available skills
9. Connecting skill marketplace
10. Starting task scheduler
11. Running final checks

### Provider Setup

After bootstrap, the user must configure at least one LLM provider:
- **Supported**: OpenAI, Google Gemini, Anthropic Claude
- The API key is validated via a real API call before saving
- Credentials are stored in the browser-local encrypted vault, never in plain state
- Security note displayed: "Your key is encrypted and stored locally"
- No account or remote service is required

### Onboarding Personalization Chat

After provider setup, an initial chat session is automatically created with a welcome message from the agent ("Loop"). The welcome message is a **personal agent introduction** — it introduces Loop by name, explains its role in human terms (help you think, organize, automate, adapt), and asks three personalization questions (name, use case, communication style). The message deliberately avoids listing technical capabilities (providers, vault, scheduler, etc.) to keep cognitive load low. Capabilities are explained on demand when the user asks "What can you do?", using the 4-tier model from the core agent prompt backed by the live `RuntimeCapabilitySnapshot`. The welcome is localized to the detected browser language (8 languages). This is a real chat session using the normal runtime, not a fake modal. After session creation, the `FirstChatTransition` component navigates to `/chat/{sessionId}` so the user lands directly in the welcome conversation.

### Capability Discovery UX

The chat interface provides lightweight capability discovery via **suggestion chips** — small pill-shaped buttons shown in two contexts:

1. **Empty state** (no active session): chips appear below the "Start a conversation" prompt. Clicking a chip creates a new session and sends the chip text as the first message.
2. **Post-welcome state** (first chat, only the welcome message exists): chips appear below the welcome message, inviting the user to explore.

Default chips (localized for 8 languages): "What can you do?", "Show my skills", "Search marketplace". When clicked, the agent responds using the 4-tier capability explanation model from the core agent prompt (available now / available after setup / installable / not available), drawing from the live `RuntimeCapabilitySnapshot`.

Key files:
- `src/lib/onboarding/capability-aware-welcome.ts` — pure functions: `buildCapabilitySummary()` (for runtime context) and `buildWelcomeMessage()` (personal welcome, no capability dump)
- `src/components/chat/suggestion-chips.tsx` — `SuggestionChips` component and `DEFAULT_DISCOVERY_CHIPS` constants

### Data Loading Gate

All Zustand store data loaders (sessions, skills, settings, approvals, scheduler, memory, vault) are deferred until onboarding completes. This prevents race conditions where `loadSettings()` could create documents before `seedAgent()` runs, and ensures no data is loaded for pages the user cannot yet access.

### Resumable Onboarding

If the user closes the browser mid-onboarding, the app detects the current stage on next visit and resumes from the correct step. Detection relies exclusively on `onboardingFlow.stage` in the bootstrap definition document — the `bootstrap.completed` flag alone is not sufficient (it may be set by legacy seeders without proper onboarding flow state).

### Error Handling

- **Bootstrap errors**: If any bootstrap step fails, the progress screen displays contextual error text with a "Try Again" button. Bootstrap is idempotent — retrying re-runs from the beginning safely.
- **First-chat errors**: If creating the initial chat session fails, an error message and "Try Again" button are shown instead of an infinite spinner. The transition message is localized to the detected browser language.
- **Reset errors**: If the reset operation fails, the error is displayed inline in the danger zone section so the user can try again.

### Local Reset

Settings → Danger Zone → "Reset All Local Data" wipes all local IndexedDB data (agent documents, conversations, memories, skills, vault secrets, scheduler tasks, provider keys, observability data) and returns the app to the first-run onboarding state. Requires typing "DELETE" to confirm, preventing accidental data loss. Errors during reset are displayed inline.

### Accessibility

- All animations respect `prefers-reduced-motion` via `motion-safe:` Tailwind prefixes
- Error containers use `role="alert"` for screen reader announcements
- Bootstrap progress uses `aria-live="polite"` and `role="progressbar"` with `aria-valuenow`
- Provider cards use `role="radio"` with `focus-visible` ring styles
- Responsive layouts adapt from mobile (375px) to desktop
- ASCII bot art is marked `aria-hidden="true"`

### Local-Only Usage

No remote account is required for baseline functionality. The entire onboarding, bootstrap, provider setup, and chat experience runs locally in the browser.

---

## Conversation System

The conversation system provides persistent multi-chat with streaming message support and automatic compaction. All data stays local in IndexedDB.

### Conversation Model

| Entity | Key Fields |
|---|---|
| `ConversationSession` | `id`, `agentId`, `title`, `titleSource` (manual/generated/fallback), `status` (active/archived), timestamps |
| `ConversationMessage` | `id`, `sessionId`, `role` (user/assistant/system/tool), `contentBlocks`, `status` (pending/streaming/completed/failed/interrupted), `linkedRunId` |
| `ConversationCheckpointSummary` | `id`, `sessionId`, `turnRangeStart`, `turnRangeEnd`, `summary`, `goals`, `unresolvedItems`, `learnedPreferences`, referenced tools/skills, memory candidates |

### Session Lifecycle

```typescript
import { createSession, listSessions, renameSession, archiveSession, getSessionWithDetails } from '@/lib/conversations';

const session = await createSession(sessionRepo, agentId, generateId, now);
const sessions = await listSessions(sessionRepo);              // newest-first
const renamed = await renameSession(sessionRepo, id, 'Title', now);
const archived = await archiveSession(sessionRepo, id, now);
const details = await getSessionWithDetails(sessionRepo, messageRepo, checkpointRepo, id);
```

### Streaming Message Lifecycle

Messages follow a state machine: `pending` → `streaming` → `completed` | `failed` | `interrupted`.

The `interrupted` status is set by the recovery service when a page reload occurs mid-stream. Interrupted messages retain their partial content and receive a `system_note` warning block. On app boot, `recoverOrphanedState()` transitions orphaned `pending`/`streaming` messages and `running` AgentRun records to terminal states before stores load.

```typescript
import { createStreamingMessage, startStreaming, appendChunk, finalizeMessage, persistUserMessage } from '@/lib/conversations';

// User messages are persisted directly as completed
const userMsg = await persistUserMessage(messageRepo, sessionRepo, sessionId, blocks, generateId, now);

// Assistant messages go through the streaming lifecycle
const msg = await createStreamingMessage(messageRepo, sessionId, generateId, now, linkedRunId);
await startStreaming(messageRepo, msg.id, now);
await appendChunk(messageRepo, msg.id, 'Hello ', now);
await appendChunk(messageRepo, msg.id, 'world', now);
await finalizeMessage(messageRepo, msg.id, 'completed', now);
```

### Title Generation

Titles are auto-generated after the first meaningful exchange (1 user + 1 assistant message). The system tries an LLM-based generator first, then falls back to a deterministic strategy (first user message truncated to 50 chars).

```typescript
import { maybeGenerateTitle, type TitleGenerator } from '@/lib/conversations';

const suggestion = await maybeGenerateTitle(sessionRepo, messageRepo, sessionId, llmGenerator, now);
// suggestion.title — the generated title
// titleSource set to 'generated' (LLM) or 'fallback' (deterministic)
```

### Conversation Compaction

Long conversations are compacted into checkpoint summaries to keep planner context manageable. Compaction is triggered when a session exceeds 40 messages. The most recent 12 messages are always preserved uncompressed. Original messages are never deleted.

```typescript
import { shouldCompact, runCompaction, type CompactionConfig } from '@/lib/conversations';

const config: CompactionConfig = { maxMessages: 40, preserveRecentCount: 12 };

if (await shouldCompact(messageRepo, sessionId, config)) {
  const result = await runCompaction(messageRepo, checkpointRepo, sessionId, config, summarizer, generateId, now);
  // result.status — 'completed' | 'failed'
  // result.checkpointId — ID of created checkpoint
  // result.messagesProcessed — number of messages summarized
}
```

Checkpoint summaries preserve: goals, unresolved items, learned preferences, referenced tools/skills, and memory candidates. The planner context later uses recent raw messages + checkpoint summaries + long-term memory retrieval.

---

## Memory System

The agent maintains persistent long-term memory across conversations. All embedding generation and vector search run locally in the browser — no remote services required.

### Memory Categories

| Category | Purpose |
|---|---|
| `episodic` | Specific events and interactions from conversations |
| `semantic` | General knowledge and facts learned over time |
| `user` | User preferences, communication patterns, expertise |
| `checkpoint` | Compressed summaries from conversation compaction |

### Memory Entry

Each memory entry stores: `id`, `agentId`, `title`, `category`, `content`, `embedding` (Float32Array, 384 dimensions), `confidence`, `importance`, `sensitivity`, `sourceRefs`, `tags`, `accessCount`, and timestamps.

### Local Embedding Model

Embeddings are generated in-browser using `@xenova/transformers` with the `Xenova/all-MiniLM-L6-v2` model (384-dimensional vectors). The model is eagerly downloaded during the onboarding bootstrap (`prepare_memory` step) so it is ready when memory operations are first needed. The browser caches the model files for subsequent visits.

```typescript
import { BrowserTransformersEmbeddingProvider } from '@/lib/memory';

const embedder = new BrowserTransformersEmbeddingProvider();
const vector = await embedder.embed('User prefers TypeScript');
// vector: Float32Array(384)
```

### Vector Search

Similarity search executes in a Web Worker using cosine similarity over stored embedding vectors. The worker receives query + candidate vectors, computes rankings, and returns top-k results.

```typescript
import { searchMemories, WorkerVectorSearchClient } from '@/lib/memory';

const vectorClient = new WorkerVectorSearchClient();
const result = await searchMemories(query, embedder, memoryRepo, vectorClient);
// result.entries — ranked MemoryEntry[]
// result.scores — cosine similarity scores (aligned by index)
```

### Memory Deduplication

All memory categories use cosine-similarity deduplication (threshold 0.85). When a new memory candidate is semantically similar to an existing entry in the same category, the existing entry is updated (content replaced, confidence/importance maximized, source ref appended) instead of creating a duplicate. Distinct facts — even in the same category — are stored as separate entries. This allows the `user` category to accumulate multiple independent facts about the user (name, preferences, communication style, etc.) rather than overwriting a single entry.

### Memory UI

The Memory view provides tabbed filtering (`All`, `Episodic`, `Semantic`, `User`, `Checkpoint`), full-text search across title/content/tags, and per-entry actions: **edit** (title, content, confidence, importance, tags) and **delete**.

### Memory Candidate Extraction

Not every message becomes a memory. The system extracts structured candidates from agent decisions and checkpoint summaries, then applies policy-aware acceptance before persisting.

```typescript
import { extractCandidate, shouldAcceptCandidate, acceptAndPersistMemory } from '@/lib/memory';

const candidate = extractCandidate(decision, sessionId, messageId, config);
if (candidate && shouldAcceptCandidate(candidate, policy)) {
  await acceptAndPersistMemory(candidate, agentId, embedder, memoryRepo, idGen, tsGen);
}
```

### Planner Retrieval

The planner retrieves top-k memories bounded by a token budget. Results match the `PlannerContext.retrievedMemories` shape.

```typescript
import { retrieveMemoriesForPlanner } from '@/lib/memory';

const memories = await retrieveMemoriesForPlanner(
  'current user query', config, embedder, memoryRepo, vectorClient,
);
// memories: Array<{ content, category, score }>
```

---

## Vault System

The vault provides browser-local secret management with encrypted storage and scoped access control.

### Model

```
Secret ──→ Binding ──→ Tool / Skill
```

- A **Secret** is an encrypted credential stored locally in IndexedDB (API key, token, etc.).
- A **Binding** connects a secret to a specific tool or skill with scoped permissions and restrictions.
- At execution time, the runtime resolves bindings to decrypt secret values — only if the vault is unlocked.

### Encryption

- **Key derivation**: PBKDF2 with 600,000 iterations, SHA-256, 16-byte random salt, producing a 256-bit AES-GCM key.
- **Encryption**: AES-GCM with a unique 12-byte random IV per encryption operation and 128-bit authentication tag.
- **Storage**: Ciphertext (`ArrayBuffer`) and IV (`Uint8Array`) stored in IndexedDB via Dexie. The derived `CryptoKey` is held only in memory.

### Local Unlock Flow

1. **First-time setup**: User creates a vault passphrase. The system generates a salt, derives a key, encrypts a verification token, and stores salt + encrypted token in IndexedDB.
2. **Returning unlock**: User enters passphrase. The system derives a key from the stored salt and attempts to decrypt the verification token. On success, the `CryptoKey` is held in memory for the session.
3. **Lock**: The derived key is cleared from memory. Happens on page unload, visibility change, explicit lock, or session timeout.
4. **No recovery**: If the passphrase is forgotten, vault secrets are permanently inaccessible. No server backup, no recovery key.

### Binding Model

Each `CredentialBinding` has:

| Field | Purpose |
|---|---|
| `secretId` | References the encrypted secret |
| `targetType` | `'tool'` or `'skill'` |
| `targetId` | ID of the tool or skill |
| `scope` | Binding scope (e.g., `'api_key'`, `'oauth_token'`) matching the target's declared requirement |
| `allowedDomains` | URL patterns the secret can be sent to (e.g., `['https://api.openai.com/*']`) |
| `allowedTools` | Tool IDs permitted to access the secret (empty = any tool) |
| `revokedAt` | Non-null if revoked; revoked bindings are immediately non-functional |

### Binding Resolution (Skill/Tool Execution)

1. Runtime checks if the vault is unlocked. If locked, execution pauses and prompts the user.
2. Runtime looks up active bindings by `targetType`, `targetId`, and `scope`.
3. Binding is validated: not revoked, target matches, tool is in allowlist, domain is in allowlist.
4. The corresponding secret is decrypted using the in-memory `CryptoKey`.
5. The decrypted value is passed to the execution context and never stored beyond that scope.

### Secret Placeholder System

The LLM never receives raw secret values. When the agent needs to reference a secret in a command, argument, or environment variable, it uses the placeholder syntax:

```
__OSL_SECRET[<secretId>]__
```

**Flow:**

1. **LLM emits placeholders**: The agent uses `__OSL_SECRET[<vaultSecretId>]__` in `system_execute_command` arguments (command, args, env, workingDirectory).
2. **Interpolation at execution boundary**: The `secret-interpolation-service` resolves all placeholders to actual decrypted values just before sending the request to the bridge. Original placeholder values are preserved as `commandTemplate`, `argsTemplate`, `envTemplate`, `workingDirectoryTemplate` fields on the bridge request.
3. **Bridge whitelisting uses templates**: The bridge matches permissions against template fields (with placeholders), never against resolved secret values.
4. **Output redaction**: All model-visible output is redacted before exposure. This includes stdout/stderr in `system_get_command_run` responses and event relay streams, the `command` block (command name + args) in `system_get_command_run` responses, command/args in `system.command.started` events, and command/args in `system.command.permission.prompted` events. The `secret-redaction-service` replaces any known secret values back to their `__OSL_SECRET[...]__` placeholders.
5. **Tracking**: The `execution-secret-tracker` maps each `runId` to the set of secrets used during interpolation, enabling redaction for that run's output. Tracking is cleaned up when the run completes.

| Service | Location | Purpose |
|---|---|---|
| `SecretInterpolationService` | `src/lib/secrets/secret-interpolation-service.ts` | Resolves `__OSL_SECRET[id]__` placeholders in strings/arrays/records via vault decryption |
| `SecretRedactionService` | `src/lib/secrets/secret-redaction-service.ts` | Replaces known secret values back to placeholders in output text |
| `ExecutionSecretTracker` | `src/lib/secrets/execution-secret-tracker.ts` | Maps runId → secrets for output redaction during command lifetime |
| `GlobalExecutionSecretTracker` | `src/lib/secrets/global-execution-secret-tracker.ts` | Singleton tracker shared across tool handlers and event relay |

### Security Guarantees

- Secrets **never** appear in planner context — the LLM only sees binding metadata (name, scope, target).
- Secrets **never** appear in LLM-visible command output — stdout/stderr are redacted before exposure.
- Secrets **never** appear in logs or event payloads.
- Secrets **never** appear in skill manifests or exported packages.
- Secrets **never** sync — vault data is device-local only.
- Binding resolution happens at execution time only — no pre-loading or caching.
- Bridge whitelist rules store templates (with placeholders), never resolved secret values.

### Services

| Service | Location | Purpose |
|---|---|---|
| `VaultEncryptionService` | `src/lib/vault/vault-encryption-service.ts` | PBKDF2 key derivation + AES-GCM encrypt/decrypt primitives |
| `VaultUnlockService` | `src/lib/vault/vault-unlock-service.ts` | Vault setup, unlock, lock, status check |
| `BindingValidationService` | `src/lib/vault/binding-validation-service.ts` | Validate bindings against tool requirements |
| `VaultManagementService` | `src/lib/vault/vault-management-service.ts` | Secret/binding CRUD, safe listing, binding resolution. `addSecret()` auto-deduplicates names (appends `-2`, `-3`, etc.) when a secret with the same name already exists. |

---

## Provider Architecture

The LLM provider system decouples the runtime from vendor-specific APIs. All providers implement internal interfaces defined in `src/types/providers.ts`. The runtime and planner depend only on `LlmProvider`, `EmbeddingProvider`, and capability interfaces — never on vendor types.

### Architecture

```
Runtime / Planner
       │
       ▼
  LlmProvider interface  ◄── src/types/providers.ts
       │
       ├── OpenAiProvider   (src/lib/providers/openai/)
       ├── GeminiProvider   (src/lib/providers/gemini/)
       └── ClaudeProvider   (src/lib/providers/claude/)
```

All HTTP calls use `fetch()` directly — no vendor SDKs. Vendor-specific request/response types are defined locally inside each adapter file and never exported. API keys are injected via a `getApiKey: () => Promise<string>` closure wired to the vault at construction time.

### Provider Registry

`ProviderRegistry` stores registered providers and supports lookup by ID, capability queries, and enumeration. The runtime creates one instance during bootstrap.

```typescript
import { ProviderRegistry, OpenAiProvider } from '@/lib/providers';

const registry = new ProviderRegistry();
registry.register(new OpenAiProvider(config, getApiKey));

const provider = registry.get('openai-gpt4o');
const supportsVoice = registry.supportsCapability('openai-gpt4o', 'voiceInput');
```

### Capability Model

Each provider declares its capabilities via `LlmProviderCapabilities`:

| Capability | OpenAI | Gemini | Claude |
|---|---|---|---|
| Text streaming | ✓ | ✓ | ✓ |
| Structured generation | ✓ (JSON schema) | ✓ (JSON mode) | ✓ (tool use) |
| Function calling | ✓ | ✓ | ✓ |
| Vision | ✓ | ✓ | ✓ |
| Speech-to-text | ✓ (Whisper) | — | — |
| Text-to-speech | ✓ (TTS-1) | — | — |
| Realtime interactive voice | ✓ (Realtime API) | — | — |
| Interruption handling | ✓ (server VAD) | — | — |

Voice and realtime are modeled as optional capability objects on `LlmProviderCapabilities`. Presence of the object indicates support; `undefined` means unsupported. The runtime checks capabilities before attempting operations.

### Provider Configuration

```typescript
import type { ProviderConfig } from '@/lib/providers';

const config: ProviderConfig = {
  id: 'openai-gpt4o',
  vendor: 'openai',
  model: {
    modelId: 'gpt-4o',
    displayName: 'GPT-4o',
    maxContextTokens: 128000,
    supportsVision: true,
    supportsFunctionCalling: true,
    supportsStreaming: true,
  },
  apiKeySecretName: 'openai-key', // vault secret name
};
```

A `MODEL_CATALOG` constant provides pre-configured `ProviderModelConfig` for well-known models (GPT-4o, GPT-4o Mini, Gemini 1.5 Pro, Gemini 1.5 Flash, Claude Sonnet, Claude Haiku).

### Normalized Error Model

All provider errors are wrapped in `ProviderError` with normalized error codes: `auth`, `rate_limit`, `context_length`, `network`, `unsupported_capability`, `invalid_response`, `unknown`. Only `rate_limit` and `network` are retryable.

### Streaming

Text streaming uses SSE (Server-Sent Events). A shared `readSseStream()` async generator parses `ReadableStream<Uint8Array>` into `SseEvent` objects. Each adapter has a thin extraction layer for its vendor-specific JSON delta format.

### Tool Calling

All three providers use native tool-calling APIs — no structured JSON output format:

- **OpenAI**: Uses `tools` array with `function` definitions. Model returns `tool_calls` in the response.
- **Gemini**: Uses `tools` with `functionDeclarations`. Model returns `functionCall` parts.
- **Claude**: Uses `tools` array with `input_schema`. Model returns `tool_use` content blocks.

Each provider maps internal `ToolDefinition[]` to its vendor-specific format and translates responses back to `LlmResponse` / `LlmResponseChunk`.

### Key Implementation Files

| File | Purpose |
|---|---|
| `src/lib/providers/provider-config.ts` | `ProviderConfig`, `ProviderVendor`, `MODEL_CATALOG` |
| `src/lib/providers/provider-error.ts` | `ProviderError`, `ProviderErrorCode`, `classifyHttpError` |
| `src/lib/providers/provider-registry.ts` | `ProviderRegistry` |
| `src/lib/providers/context-mapper.ts` | `plannerContextToMessages()` |
| `src/lib/providers/sse-reader.ts` | `readSseStream()` |
| `src/lib/providers/openai/openai-provider.ts` | `OpenAiProvider` (streaming, structured, voice, realtime) |
| `src/lib/providers/gemini/gemini-provider.ts` | `GeminiProvider` (streaming, structured) |
| `src/lib/providers/claude/claude-provider.ts` | `ClaudeProvider` (streaming, structured via tool use) |

---

## Settings & Provider Configuration

The settings system provides user-facing configuration for the agent, LLM providers, compaction, memory, UI preferences, sync, and marketplace behavior. All settings are persisted locally as an `AgentSettings` document in IndexedDB.

### Settings Model

| Field | Type | Default | Description |
|---|---|---|---|
| `defaultProvider` | `string` | `'openai'` | Active LLM provider (`openai`, `gemini`, `claude`) |
| `model` | `string` | `'gpt-4o'` | Active model ID |
| `defaultModelPerProvider` | `Record<string, string>` | Per-vendor defaults | Preferred model per provider |
| `preferredLanguage` | `string` | `'en'` | User's preferred language |
| `compactionThresholds` | `object` | `{ maxTurns: 50, maxTokenBudget: 8000, preserveRecentTurns: 10 }` | Conversation compaction triggers |
| `memoryRetrievalLimits` | `object` | `{ maxResults: 10, minRelevanceScore: 0.5 }` | Memory search constraints |
| `uiPreferences` | `object` | `{ theme: 'system', compactMode: false }` | UI display preferences |
| `syncPreferences` | `SyncPreferences` | `{ enabled: false, secretSyncPolicy: 'never', syncIntervalMs: 300000, deviceName: null }` | Sync preferences (local-only default) |
| `marketplacePreferences` | `object` | `{ autoUpdateInstalled: true, allowPrerelease: false }` | Marketplace behavior flags |

### Provider Setup Flow

1. User navigates to **Settings > Providers**
2. Selects a provider (OpenAI, Gemini, or Claude)
3. Enters API key in a password field
4. Clicks **Save key** — key is encrypted via the vault and stored as a `SecretRecord`
5. The input field is cleared immediately; the key value never persists in React state
6. A **Configured** badge appears next to the provider

### Vault-Linked Credential Flow

```
User enters API key
       │
       ▼
saveProviderApiKey()
       │
       ▼
Vault encrypt (AES-GCM) → SecretRecord in IndexedDB
       │
       ▼
providerKeyStatus[vendor] = true (boolean only, no key value in store)
```

- Secret name convention: `provider_{vendor}_api_key`
- Keys are never exposed in UI state, logs, or planner context
- The runtime resolves keys at execution time through the vault binding system

### Key Files

| File | Purpose |
|---|---|
| `src/types/agent.ts` | `AgentSettings` type definition |
| `src/lib/settings/settings-validation-service.ts` | Pure validation functions |
| `src/lib/settings/settings-service.ts` | Load, save, update settings via repository |
| `src/lib/settings/provider-config-service.ts` | Provider API key management via vault |
| `src/stores/settings-store.ts` | Zustand vanilla store for settings state |
| `src/stores/settings-store-context.ts` | React context + hooks |
| `src/components/settings/settings-view.tsx` | Tabbed settings UI (10 tabs) |
| `src/components/settings/memory-compaction-section.tsx` | Combined Memory & Compaction settings |
| `src/app/settings/page.tsx` | Next.js route |
| `src/components/settings/bridge-settings-section.tsx` | Bridge settings tab section |
| `src/components/bridge/bridge-cta.tsx` | Agent-triggered bridge CTA banner |
| `src/components/approvals/approval-summary.ts` | Approval summary parser for system tool operations |
| `src/lib/bridge/bridge-status-display.ts` | Pure functions mapping BridgeStatus to UI display values |

### Settings Tabs

The settings UI has 10 tabs: General, Agent Documents, MCP Servers, Local MCP Server, File Access, Long-Running Tasks, Bridge, Memory & Compaction, Sync & Marketplace, Danger Zone.

### Bridge Settings Tab

The **Bridge** tab in Settings displays:

- **Status**: Current bridge status (unknown / not installed / not running / connected / outdated / handshake failed / session expired), port, bridge version, and session state.
- **Capabilities**: Compact badge row of 10 capabilities (mcp_proxy, filesystem, awake, system_info, system_tools, tool_install_recipes, command_permissions, tray_mode, health, version) showing active/inactive state.
- **Bridge Port Configuration**: Displays and persists a single configured localhost bridge port. The default port is `47832`.
- **Actions**: Download Bridge (OS-specific URL), Open Bridge, Connect/Reconnect Bridge, Disconnect Bridge.
- **Command Whitelist**: Manage whitelisted commands for bridge execution.

### Bridge CTA (Agent-Triggered)

The `BridgeCta` component renders contextual banners when the agent recommends or requires the bridge:

- **Required**: Red banner with download/retry actions, no dismiss.
- **Recommended**: Amber banner with setup/open/retry actions and dismiss.
- **Optional**: Not rendered.

Adapts actions based on bridge status (not installed → download, outdated → update, available → connected confirmation).

---

## Agent Runtime Architecture

The agent runtime is the core execution engine that ties together all subsystems. It runs entirely in the browser and processes user messages through an agentic loop. The runtime uses **native LLM tool calling exclusively** — there is no decision JSON, action array, or structured plan output mode. The LLM communicates actions only through tool calls and natural language text.

### Runtime Flow

```
User Message / System Event
        │
        ▼
   Create AgentRun  ──→  Persist to agentRuns table
        │
        ▼
   Build System Prompt  ──→  Agent docs + policies + memories + capabilities
   Build Tool Definitions  ──→  From ToolRegistry (runtime tools + installed tools)
        │
        ▼
   ┌─── Agentic Loop (max 50 iterations) ───┐
   │                                         │
   │  Call LLM Provider                      │
   │  (generateResponseStream with tools)    │
   │         │                               │
   │         ▼                               │
   │  Stream text deltas → assistant message │
   │  Accumulate tool calls                  │
   │         │                               │
   │         ▼                               │
   │  If end_turn (text only) → complete run │
   │                                         │
   │  If tool_use (has tool calls):          │
   │    For each tool call:                  │
   │      ├── Resolve from ToolRegistry      │
   │      ├── Policy engine check            │
   │      ├── If approval required → pause   │
   │      └── Execute tool handler           │
   │    Append tool results to conversation  │
   │    Continue loop                        │
   └─────────────────────────────────────────┘
        │
        ▼
   Emit run.completed / run.failed
```

### Planner Context

The planner context is assembled from multiple sources, with strict budget controls:

| Slot | Source | Budget Rule |
|------|--------|-------------|
| System preamble | Core agent prompt + AgentProfile + IdentityDefinition + SoulDefinition + Runtime capability snapshot | Full inclusion |
| Policies | PolicySet (serialized) | Full inclusion |
| User model | UserModel (serialized) | Full inclusion |
| Recent raw turns | Last N messages (default 15) | Bounded, most recent only |
| Checkpoint summaries | ConversationCheckpointSummary[] | Replaces old raw history |
| Retrieved memories | Top-k by similarity × importance | Pre-filtered before context |
| Active objective | Current user goal | Full inclusion |

```typescript
import { buildPlannerContext } from '@/lib/runtime/planner-context-builder';

const context = buildPlannerContext({
  agentState: bundle,           // AgentStateBundle (8 documents)
  recentRawMessages: messages,  // Bounded to maxRecentTurns
  checkpointSummaries,          // Compressed old history
  retrievedMemories,            // Top-k semantic matches
  activeObjective: 'Help user debug their app',
  maxRecentTurns: 15,           // Default
  runtimeCapabilities: snapshot, // Optional: RuntimeCapabilitySnapshot
});
```

### Agent Prompting Architecture

The system prompt is assembled from three layers:

1. **Core Agent Prompt** (`src/lib/runtime/core-agent-prompt.ts`): A static, code-defined prompt that gives the agent its product identity ("OS Loop AI"), architecture awareness (local-first, encrypted vault, etc.), and behavioral rules. This is a pure function — not a stored document — so the agent cannot self-modify its own truthfulness rules. The core prompt includes these sections:
   - **Architecture** — client-first, local-first, encrypted vault, API key model
   - **Operating Model** — persistent identity, memory continuity, action types, careful memory use
   - **Subsystems** — Memory, Vault, Skills, Marketplace (availability ≠ installed), Scheduler, Sync (doesn't define baseline), Voice (provider-dependent)
   - **Capability Truthfulness Rules** — strict rules about active/not_configured/unavailable states, honesty about pending approvals and uncompleted actions
   - **Capability Explanation Behavior** — 4-tier response structure for "what can you do?" queries: (1) Available now, (2) Available after setup, (3) Installable from marketplace, (4) Not available
   - **User Education** — explains tools, skills, marketplace, local-first, sync, approvals, memory, personalization, and reset/wipe behavior
   - **Tool Usage** — guidance for self_modify_document, memory_write, agent_read_document, memory_search, skill_list_installed, skill_search_installed, skill_uninstall, and marketplace_get_details
   - **Reuse-Before-Generate Policy** — check installed skills → search marketplace → generate locally
   - **Self-Modification Rules** — which agent documents can be modified and which require approval
   - **Approvals and Governance** — policy gates, pending state transparency, explicit consent for high-impact actions
   - **Onboarding Behavior** — conditional section included only during onboarding (stage-specific guidance)
   - **Communication Style** — direct, factual, user-owned assistant tone (general personality delegated to soul document)
   - **Language** — respond in the user's preferred language

2. **Agent Personality** (from persistent agent documents): Profile bio, identity role/traits/behavioral anchors, and soul principles/values/tone. These are user-customizable via the agent document system.

3. **Runtime Capability Snapshot** (`src/lib/runtime/runtime-capability-snapshot.ts`): A dynamic block computed fresh each run from real runtime state. It tells the agent exactly what is available right now:

| Capability | State Logic |
|------------|-------------|
| LLM Provider | `active` if provider configured with API key; `not_configured` if using local fallback |
| Voice | `active` if provider has voiceInput/voiceOutput/realtimeConversation capabilities |
| Memory | Always `active` (system always exists) |
| Vault | Always `active` (system always exists) |
| Scheduler | Always `active` |
| Marketplace | Always `active` |
| Sync | `active` if enabled in settings; `not_configured` if disabled |
| Onboarding | Current onboarding stage (not_started, environment_ready, provider_configured, onboarding_complete) |
| Language | User's preferred locale (BCP-47 code) |
| Pending Approvals | Count of pending approval requests (shown only when non-zero) |

Capability states: `active` (working now), `not_configured` (needs user action), `unavailable` (not in environment).

The snapshot now also includes environment-aware data:

| Capability | State Logic |
|------------|-------------|
| MCP Servers | List of connected servers with name, status, and tool count |
| Filesystem Handles | Count of granted file/directory handles |
| Scheduled Tasks | Count of active scheduler tasks |
| Wake Lock | Available/active state plus user preference |

These are formatted in the system prompt so the agent sees connected MCP servers, filesystem access, and scheduler state in every turn.

The agent is instructed to only describe capabilities that appear in its Runtime Status section and to never claim capabilities it cannot verify.

### Capability Awareness & Environment State

The agent self-evolution system (`src/lib/runtime/environment-state/`) provides reactive, event-driven awareness of the runtime environment.

**EnvironmentStateStore** — An in-memory store created per agent run that:
- Seeds initial state from MCP connection manager, filesystem handle repo, scheduler task repo, and wake lock manager
- Subscribes to `RuntimeEventBus` events for live incremental updates (MCP connect/disconnect, wake lock acquire/release, scheduler triggers)
- Returns a frozen `EnvironmentState` snapshot on demand via `getState()`
- Disposes all subscriptions when the run completes

**Agent Tooling for Environment Management:**

| Tool | Purpose |
|------|---------|
| `runtime_get_capability_snapshot` | Comprehensive snapshot of all capabilities: MCP servers (with tools/resources/prompts), filesystem handles, wake lock, scheduler tasks, policy constraints. Supports `skillScope` for filtered views. |
| `runtime_assess_long_running_risk` | Advisory tool: assesses risk level (low/medium/high/critical) based on task duration and interruption sensitivity. Returns wake lock recommendation, mitigations, and resumability notes. Never auto-acquires wake lock. |
| `runtime_get_capability_overview` | Basic overview: tool count, MCP server count, wake lock status, handle count, task count. |

**Skill-Aware Capability Filtering:** When `runtime_get_capability_snapshot` is called with a `skillScope` parameter, it filters filesystem handles to those granted to the skill and evaluates policy to determine which MCP tools the skill can access.

**Key files:**
- `src/lib/runtime/environment-state/environment-state-store.ts` — Reactive state store
- `src/lib/tools/handlers/runtime/runtime-get-capability-snapshot.ts` — Comprehensive snapshot tool
- `src/lib/tools/handlers/runtime/runtime-assess-long-running-risk.ts` — Wake lock advisory tool

### Policy Engine

#### Legacy Tool-Call Policy Engine

The legacy policy engine (`src/lib/runtime/policy-engine.ts`) evaluates each tool call before execution. Built-in rules:

| Tool Name | Policy |
|---------------|--------|
| `self_modify_document` | Always requires user approval |
| `memory_write` (user category) | Requires user approval |
| All others | Allowed by default |

Custom rules can be added and are evaluated before built-in rules (first non-null result wins).

```typescript
import { evaluatePolicy } from '@/lib/runtime/policy-engine';

const result = evaluatePolicy(policySet, { name: 'self_modify_document', args: { documentType: 'user_model' } });
// result.allowed, result.requiresApproval, result.reason
```

#### Unified Policy Engine

The unified policy engine (`src/lib/policy/`) provides centralized policy enforcement across all capability domains with a single entry point.

**Action categories:**

| Domain | Actions |
|--------|---------|
| Filesystem | `filesystem.open`, `filesystem.read`, `filesystem.write`, `filesystem.relink` |
| MCP Client | `mcp.connect`, `mcp.disconnect`, `mcp.call_tool`, `mcp.request_add_server` |
| MCP Server | `mcp_server.expose_tool`, `mcp_server.expose_resource`, `mcp_server.handle_request` |
| Wake Lock | `wake_lock.acquire`, `wake_lock.release` |
| Scheduler | `scheduler.create_task`, `scheduler.modify_task`, `scheduler.delete_task` |
| Bridge System | `system.get_os_info`, `system.list_tools`, `system.locate_tools`, `system.install_tool`, `system.execute_command`, `system.terminate_command_run`, `system.list_install_recipes`, `system.resolve_install_recipe` |

**Decision outcomes:** `allow`, `deny`, `require_user_approval`

Every non-allow decision includes structured explainability (reasonCode, message, matchedRule) and emits a `policy.evaluated` audit event.

**Bridge system tool policy rules:**
- `system.get_os_info`, `system.list_tools`, `system.locate_tools`, `system.list_install_recipes`, `system.resolve_install_recipe`: auto-allowed when bridge is active, denied otherwise
- `system.install_tool`: always requires user approval when bridge is active, denied otherwise. Recipe-based installs (`installSource: 'recipe'`) use reason code `system_install_requires_approval`. Custom installs (`installSource: 'custom'`) use reason code `system_custom_install_requires_approval` to signal elevated sensitivity (no curated recipe available).
- `system.execute_command`: always requires user approval when bridge is active, denied otherwise
- `system.terminate_command_run`: auto-allowed when bridge is active (safety action), denied otherwise

**Recipe-first install decision logic** (`src/lib/tools/install-decision.ts`): Pure function `resolveInstallDecision()` implements the recipe-first decision tree: (1) bridge inactive → unavailable, (2) no `tool_install_recipes` capability → custom fallback, (3) recipe resolves → use recipe, (4) recipe fails with `tool_not_found` → custom fallback, (5) recipe fails with platform/arch/method error → surface error. Returns `InstallDecisionResult` discriminated union with outcomes: `unavailable`, `recipe`, `custom`, `error`.

**Install source metadata** (`installSource: 'recipe' | 'custom'`): The `system_install_tool` handler requires an `installSource` field that indicates whether the install command came from a curated recipe or a custom agent proposal. This field is agent-side metadata only and is stripped before forwarding to the bridge. It flows through the policy engine (for sensitivity differentiation), approval metadata (`systemInstallProposal.installSource`), and approval UI (badge: "Curated Recipe" green / "Custom Install" amber).

**Scheduled task system tool scope:** Tasks can declare `systemToolScope` to indicate they use privileged system operations (`installTools`, `executeCommands`). Creating or modifying such tasks always requires approval. Once approved, the scope is persisted with the task and future runs can use bridge-backed operations without re-approval. Tasks may optionally declare `allowedInstallSources: { recipe: boolean, custom: boolean }` to control whether recipe-based and/or custom installs are permitted.

**Policy definitions** are stored as optional fields on the `PolicySet` AgentDocument: `filesystemPolicy`, `mcpClientPolicy`, `mcpServerPolicy`, `schedulerPolicy`, `systemToolsPolicy`, `skillPolicyOverrides`.

```typescript
import { createUnifiedPolicyEngine } from '@/lib/policy';

const engine = createUnifiedPolicyEngine({
  policyConfigProvider: () => ({ policySet, agentSettings, skillOverrides: {} }),
  eventBus,
  idGen,
  tsGen,
});

const decision = engine.evaluate('filesystem.read', {
  skillId,
  userInitiated: false,
  targetHandleSkillIds: record.grantedToSkillIds,
});
// decision.outcome, decision.reasonCode, decision.message, decision.matchedRule
```

**Code organization:**
- `src/lib/policy/types.ts` — all type definitions
- `src/lib/policy/unified-policy-engine.ts` — core engine
- `src/lib/policy/rules/filesystem-rules.ts` — filesystem domain rules
- `src/lib/policy/rules/mcp-client-rules.ts` — MCP client domain rules
- `src/lib/policy/rules/mcp-server-rules.ts` — MCP server domain rules
- `src/lib/policy/rules/wake-lock-rules.ts` — wake lock domain rules
- `src/lib/policy/rules/scheduler-rules.ts` — scheduler domain rules

The unified engine is injected as an optional dependency into each subsystem. When not provided, subsystems behave exactly as before (backward compatible).

### Runtime Event Model

The runtime emits structured events through an internal event bus. All 90 event types are defined in `src/types/events.ts`.

| Category | Events |
|----------|--------|
| Run lifecycle | `run.created`, `run.status`, `run.completed`, `run.failed` |
| Thinking | `thinking.started`, `thinking.updated`, `thinking.completed` |
| Tool execution | `tool.started`, `tool.progress`, `tool.completed`, `tool.failed` |
| Skill execution | `skill.started`, `skill.progress`, `skill.completed`, `skill.failed` |
| Marketplace | `marketplace.search.started/completed` (includes `sourcesSummary`), `skill.install.started/completed` (includes `sourceRepositoryId`, `sourceRepositoryUrl`), `skill.generate.started/completed` (`fallbackAfterSearch` flag) |
| Approvals | `approval.requested`, `approval.resolved` |
| Messages | `assistant.message.started`, `assistant.message.delta`, `assistant.message.completed` |
| Memory | `memory.persisted` |
| Conversation | `conversation.compacted` |
| Voice | `voice.state.changed` |
| Policy | `policy.evaluated` |

**Thinking safety**: `thinking.updated` events contain only safe summaries — never raw chain-of-thought, system prompts, secrets, user model content, or policy content. Sensitive patterns are stripped and replaced with `[internal reasoning]`.

```typescript
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';

const bus = createRuntimeEventBus({ idGen, tsGen, eventLogRepo });
bus.subscribe('run.completed', (event) => { /* handle */ });
bus.subscribeAll((event) => { /* log all events */ });
```

Events can optionally persist to `runtimeEventLogs` table for replay and observability.

### Run Persistence

Every execution is auditable:

| Table | Entity | Purpose |
|-------|--------|---------|
| `agentRuns` | `AgentRun` | One record per execution. Tracks session, trigger, status, timing, tool call count, error. |
| `agentRunSteps` | `AgentRunStep` | One record per tool call executed. Stores tool name, args, result, step number, and timing. |
| `runtimeEventLogs` | `RuntimeEventLogRecord` | Persisted event stream for replay and debugging. |

```typescript
import { executeRun } from '@/lib/runtime/agent-runtime-engine';

const result = await executeRun(deps, sessionId, 'user_message', objective, messages, checkpoints, memories);
// result.run — AgentRun (persisted)
// result.steps — AgentRunStep[] (persisted)
// result.paused — true if approval requested
// result.pauseReason — description of what needs approval
```

### Key Runtime Files

| File | Purpose |
|------|---------|
| `src/lib/runtime/agent-runtime-engine.ts` | Core agentic loop, tool-calling execution, run lifecycle |
| `src/lib/runtime/planner-context-builder.ts` | Assembles PlannerContext from agent docs + conversation + memory |
| `src/lib/runtime/policy-engine.ts` | Policy evaluation with extensible rule chain |
| `src/lib/runtime/thinking-summary-emitter.ts` | Safe thinking event emission with sensitive content filtering |
| `src/lib/events/runtime-event-bus.ts` | Typed pub/sub event bus with optional persistence |
| `src/lib/runtime/self-modification-service.ts` | Agent self-modify document execution with audit |
| `src/lib/runtime/document-patch-validator.ts` | Validates allowed/forbidden document fields per type |
| `src/lib/runtime/approval-workflow-service.ts` | Creates and resolves approval requests |
| `src/lib/runtime/rollback-service.ts` | Restores previous document state from change log |
| `src/lib/runtime/run-resume-service.ts` | Resumes paused runs after approval resolution |
| `src/lib/runtime/run-runtime-manager.ts` | Active run tracking, start/resume/retry/cancel API |
| `src/lib/runtime/chat-runtime-runner.ts` | Orchestrates context building and calls executeRun |
| `src/lib/conversations/recovery-service.ts` | Detects interrupted runs on app boot, classifies recoverability |
| `src/lib/db/repositories/run-checkpoint.repository.ts` | Checkpoint CRUD for safe resume |
| `src/lib/runtime/checkpoint-garbage-collector.ts` | Garbage collection for stale checkpoint data |
| `src/components/chat/run-recovery-banner.tsx` | Recovery UI (resume/retry/dismiss) |

### Checkpoint Retention Policy

Run checkpoints are garbage-collected based on the run's terminal status:

| Run Status | Checkpoint Retention | Rationale |
|---|---|---|
| `completed` | Immediate (on terminal event) | No recovery value |
| `failed` | Immediate (on terminal event) | Cannot resume from failed state |
| `cancelled` | Immediate (on terminal event) | User explicitly cancelled |
| `interrupted` (dismissed) | On user dismiss | User chose not to recover |
| `interrupted` (stale) | 24 hours from `completedAt` | Grace period; after 24h context is stale |

`AgentRun` metadata records are never garbage-collected — they are lightweight and needed for run history.

**Cleanup triggers:**
1. **Startup** — after `recoverOrphanedState()` completes, `collectStaleCheckpoints()` removes checkpoints for interrupted runs older than 24 hours
2. **User dismiss** — when the user clicks "Dismiss" on the recovery banner, `collectDismissedRun(runId)` removes that run's checkpoints from IndexedDB

### Run Lineage & Idempotency

Runs carry durable lineage metadata for auditability and replay safety:

| Field | On `AgentRun` | Set When |
|-------|--------------|----------|
| `predecessorRunId` | `UUIDv7 \| null` | Resume from checkpoint — links to interrupted run |
| `retriedFromRunId` | `UUIDv7 \| null` | Retry from last message — links to failed/interrupted run |

**Triggers**: The `RunTrigger` type includes `'retry'` for retried runs. A retried run is semantically distinct from a fresh `'user_message'` run — the `run.created` event includes `retriedFromRunId` for tracing.

**Checkpoint consistency validation**: Before resuming from a checkpoint, `validateCheckpointConsistency()` enforces invariants:
- `pre_llm_call` checkpoints must have empty `pendingToolCalls` and `completedToolResults`
- `post_tool_result` checkpoints must have all `completedToolResults.callId` values present in `pendingToolCalls`
- Inconsistent checkpoints are rejected (downgraded to retry or blocked)

**Tool execution tracking**: Each `RunCheckpoint` includes `completedToolCallIds: string[]` — the cumulative set of all tool call IDs completed across the run (and seeded from the predecessor on resume). Tool handlers receive `predecessorRunId` in the `ToolExecutionContext` for idempotency-aware tools.

**Unsafe phase downgrade**: When a checkpoint exists at an unsafe phase (`post_tool_calls_received`, `pre_completion`), the classifier downgrades to `retryable` and attaches `downgradedFromCheckpoint` metadata (checkpoint ID + unsafe phase) for observability.

### E2E Test Coverage (Playwright)

The persistent run runtime and recovery system is covered by browser-level end-to-end tests in `e2e/run-recovery.spec.ts`. These tests verify user-visible product guarantees using real page navigation and reload — not unit-level mocks.

| Scenario | What is verified |
|----------|-----------------|
| Navigation continuity | Run continues while user navigates to Settings and back; no interruption banner appears |
| Reload interruption | Page reload during active run triggers `recoverOrphanedState()`; recovery banner appears with correct classification |
| Retry from last message | Non-resumable interrupted run → "Retry from last message" button → new run completes from last user message |
| Resume from checkpoint | Resumable interrupted run with valid checkpoint → "Resume" button → run continues from checkpoint |

Tests use deterministic setup via IndexedDB seeding (`e2e/helpers/seed-db.ts`) and Playwright route interception (`page.route()`) for controlling LLM call timing. No test-only code is added to the production app.

```bash
npm run test:e2e                                    # Run all E2E tests
npx playwright test e2e/run-recovery.spec.ts        # Run recovery tests only
```

---

## Self-Modification Rules

The agent can modify its own persistent documents (identity, user model, settings, etc.) through the `self_modify_document` tool. All self-modifications go through a validation and approval pipeline.

### Document Patch Validation

Each document type has explicit field-level access rules for agent-initiated patches:

| Document Type | Agent-Allowed Fields | Forbidden Fields |
|---|---|---|
| `agent_profile` | `name`, `bio`, `avatarUrl`, `displayPreferences` | — |
| `agent_settings` | `temperature`, `model`, `defaultProvider`, `maxTokens`, `preferredLanguage`, `uiPreferences`, `compactionThresholds`, `memoryRetrievalLimits`, `defaultModelPerProvider`, `marketplacePreferences`, `voiceSettings` | `syncPreferences` |
| `user_model` | All fields (wildcard) | — |
| `identity_definition` | `traits`, `roleDefinition` | `behavioralAnchors` |
| `soul_definition` | `principles`, `values`, `toneGuidelines`, `personalityConstraints` | `ethicalBoundaries` |
| `policy_set` | None (fully locked) | All fields |
| `boot_definition` | None (fully locked) | All fields |
| `bootstrap_definition` | None (fully locked) | All fields |

User-initiated patches bypass all validation rules.

### Self-Modification Flow

```
Tool Call: self_modify_document
        │
        ▼
  Policy Engine → requiresApproval: true
        │
        ▼
  Create ApprovalRequest (status: pending)
        │
        ▼
  Pause Run (status: paused)
        │
        ▼
  User resolves in Approval Center
        │
  ┌─────┴─────┐
  │ Approved   │ Denied / Cancelled
  │            │
  ▼            ▼
  Validate     Skip action,
  Patch        complete/fail run
  │
  ▼
  Apply Patch → Bump version
  │
  ▼
  Persist AgentChangeLog
  │
  ▼
  Emit document.changed event
  │
  ▼
  Resume Run
```

---

## Approval Workflow

The approval system gates sensitive tool calls behind user review before execution.

### Approval-Gated Action Categories

| Category | Trigger |
|---|---|
| `self_modify_document` | All agent-initiated document modifications |
| `memory_write` (user category) | Writing to user memory |
| `skill_install` | When `policySet.toolApprovalRequirements.skill_install` is true |
| `skill_uninstall` | Always requires approval (destructive operation) |
| Sensitive tool execution | When `toolId` is in `policySet.toolApprovalRequirements` |
| Sensitive binding usage | When `toolId` is classified as `'sensitive'` in `policySet.dataSensitivityClassifications` |
| `bridge_system_tool_install` | `system_install_tool` always requires approval when bridge active. `gatedAction` includes `systemInstallProposal` with `toolId`, `displayName`, `installMethod`, `requestedVersion`, `reason`, `installSource` (`'recipe'` / `'custom'` / `null`). Custom installs use elevated reason code. |
| `bridge_system_command_execute` | `system_execute_command` always requires approval when bridge active. `gatedAction` includes `systemCommandProposal` with `command`, `args`, `workingDirectory`, `reason`. |
| Scheduled task with system tools | Creating or modifying a task with `systemToolScope.usesSystemTools: true` requires approval |

### Approval Lifecycle

1. **Runtime detects approval-gated tool call** — the policy engine returns `requiresApproval: true`
2. **ApprovalRequest created** — persisted with status `'pending'`, stores the gated tool call context (`toolCallId`, `toolName`, `args`) in `gatedAction`
3. **Run paused** — status changes to `'waiting_approval'`, `run.paused` event emitted, checkpoint saved at `post_tool_calls_received` phase
4. **User resolves** — approve, deny, or cancel via Approval Center
5. **ApprovalDecisionRecord persisted** — records who resolved and how
6. **Approval consumed** — `approval.consumed` event emitted, then:
   - **Approved**: original run marked `interrupted`, approval transitions `approved → consumed`, a successor run is created via `RunRuntimeManager.resumeRun()` with trigger `'approval_response'`. The successor resumes from the `post_tool_calls_received` checkpoint, executes the gated tool calls (bypassing re-approval via `bypassApprovalToolCallIds`), and continues the agentic loop. Replay protection prevents double-execution of already-completed tool calls. `run.resumed` event emitted.
   - **Denied**: gated tool call skipped, approval transitions `denied → consumed`, run completes gracefully. `run.completed` event emitted.
   - **Cancelled**: approval transitions `cancelled → consumed`, run fails with cancellation error. `run.failed` event emitted.
   - **Resume failure**: if approved but re-entry fails (missing checkpoint, invalid phase, engine error), approval transitions `approved → resume_failed`, run marked `failed`. `approval.consumed` event emitted with `success: false`.

#### Approval Status State Machine

```
pending ──→ approved ──→ consumed       (re-entry succeeded)
         │           └──→ resume_failed  (re-entry failed)
         ├──→ denied  ──→ consumed       (graceful completion)
         └──→ cancelled ─→ consumed      (run failed)
```

Terminal states: `consumed`, `resume_failed`. The `approved`/`denied`/`cancelled` states are transient intermediate states.

### Paused/Resumed Run Behavior

- Paused runs have `status: 'waiting_approval'` in the `agentRuns` table
- The `RunResumeService` validates the checkpoint, transitions the original run and approval status, and delegates to the `RunRuntimeManager` for approved requests
- The engine's `executeRunFromCheckpoint` handles `post_tool_calls_received` phase by skipping the LLM call on the first iteration and executing the restored pending tool calls directly
- All approval events (`approval.created`, `approval.requested`, `approval.resolved`, `approval.consumed`, `run.paused`, `run.resumed`) are broadcast via the `RuntimeEventBus`
- **Idempotency**: double approval is safe — `resolveApproval` rejects non-pending requests, `resumeRun` treats `consumed`/`resume_failed` as no-ops
- **Crash recovery**: if the app crashes between `resolveApproval` (status=`approved`) and `resumeRun` (status=`consumed`), `recoverOrphanedState()` automatically calls `resumeRun()` to complete the interrupted resume. If auto-resume fails, the run falls through to normal classification for user-visible recovery.
- **Resume failure recovery**: when checkpoint validation fails (missing or wrong phase), both the run and approval transition to terminal states (`failed` / `resume_failed`). Failed runs with `resume_failed` approvals are surfaced during recovery as `retryable` (if a last user message exists), giving the user a Retry button instead of a dead-end.
- **Error clearing**: the approval store clears stale errors at the start of each new action (approve/deny/cancel), preventing confusing leftover error messages.
- Edge cases handled: double approval, missing checkpoint, wrong checkpoint phase, concurrent submissions, resume failure after approval, auto-resume on reload

---

## Product Studio (`/studio`)

Dedicated web UI for the `startup-product-studio` agentic skill. Provides a purpose-built control surface for multi-phase product development instead of relying on generic chat or workspace views.

### Features

- **Studio list** — `/studio` lists all product studio workspaces with project/phase info
- **Create dialog** — studio name, first project, code projects (name/type/tech stack)
- **Phase timeline** — vertical timeline of 8 phases (discovery → release-readiness) with completed/active/upcoming indicators, role badges, roadmap milestones, and gate decision history
- **Schema-aware gate decisions** — detects `approve/reject/revise/pause/cancel` input schemas and renders structured buttons with feedback textarea instead of freeform text
- **Artifact panel** — filtered by active project, grouped by type, expandable content; roadmap artifacts render a structured view (product summary, scope, project topology, phases with risk/complexity badges, milestones, assumptions, open questions) instead of raw JSON, with automatic fallback for legacy artifacts
- **Active run sidebar** — run status/progress, step budget counter, pause/cancel/continue/retry controls, bridge job waiting indicator
- **Project selector** — dropdown for multi-project studios
- **Role badges** — color-coded per role (CEO, PM, UX/UI, Architect, Developer, QA)
- **Bridge required banner** — amber notification when implementation/QA phases need the bridge for code execution
- **Bootstrap progress panel** — per-code-project bootstrap status (pending → git_initialized → claude_configured → ready)
- **Roadmap phase progress** — per-roadmap-phase sub-progress within implementation (planning → implementing → QA → PM review → user review) with artifact indicators
- **Redirection controls** — user direction buttons (Redefine Roadmap, Reorder Phases, Reduce/Expand Scope, Change Priorities, Pivot, Pause, Stop) contextually shown based on project state
- **Roadmap version indicator** — shows version count when multiple roadmap versions exist

### Roadmap-First Workflow

After discovery phase approval, roadmap generation is automatically triggered:

1. Discovery steps execute → summary → user approval
2. If approved → roadmap auto-generated → roadmap approval gate
3. Approved roadmaps are stored as versioned `RoadmapVersion` entries
4. Revisions create new versions, preserving history

### Canonical Roadmap Artifact

Roadmap artifacts use a canonical structured schema (`RoadmapArtifactContent`) with 7 sections:

1. **productSummary** — description, target users, core value proposition
2. **productScope** — included features and explicitly excluded items
3. **projectTopology** — technical projects (web, backend, mobile, etc.) with purpose and tech considerations
4. **phases** — each with id, name, description, goals, deliverables, involvedProjects, dependencies, riskLevel (low/medium/high), estimatedComplexity (low/medium/high), and validationCriteria
5. **milestones** — meaningful checkpoints across phases with success criteria
6. **assumptions** — explicit assumptions made during generation
7. **openQuestions** — items needing user clarification

The structured roadmap renderer (`roadmap-artifact-renderer.tsx`) provides a rich visual display with expandable phase cards, risk/complexity badges, scope included/excluded columns, and milestone phase references. Non-canonical (legacy) artifacts fall back to raw JSON rendering.

### Per-Implementation-Phase Validation Cycle

During implementation, work is broken into sub-phases aligned with roadmap entries. Each sub-phase follows:

1. Plan → User approves plan → Code execution → Implementation report → QA validation → PM alignment → User gate decision

Sub-phase statuses: `not_started` → `planning` → `plan_approved` → `implementing` → `qa_validating` → `pm_reviewing` → `user_reviewing` → `completed`/`failed`

### User Redirection

Users can redirect development at any point via the `redirect` action: `redefine-roadmap`, `redefine-phase`, `reorder-phases`, `reduce-scope`, `expand-scope`, `pivot`, `change-priorities`, `pause`, `continue`, `stop`.

### Bridge-Backed Implementation

When the OS Loop Bridge is connected, the implementation phase goes beyond planning to execute code:

1. **Repository bootstrap** — `git init`, `.gitignore`, `README.md`, initial commit per code project
2. **`.claude` configuration** — generates and writes `.claude/` directory with coding standards, architecture context, testing expectations, TDD guidance, quality gates, agent prompts, and command templates
3. **Claude Code execution** — phase-oriented invocations of `claude --print` with explicit goals, tracked as bridge jobs
4. **Approval gates** — user approval between each execution phase

Without the bridge, the implementation phase produces planning-only artifacts.

### Key Files

| File | Purpose |
|------|---------|
| `src/types/studio.ts` | Domain types (PhaseId, RoleId, StudioState, ProjectRecord, RoadmapVersion, ImplementationPhaseRecord, UserRedirectionAction, RoadmapArtifactContent, isRoadmapArtifactContent, etc.) |
| `src/types/skill-module.ts` | SkillHostBridge capability interface and bridge result types |
| `src/hooks/use-studio-state.ts` | Typed selector hooks over SkillWorkspace.state with bootstrap field normalization |
| `src/app/studio/page.tsx` | Studio list page |
| `src/app/studio/[workspaceId]/page.tsx` | Studio detail page with bridge banner and bootstrap panel |
| `src/components/studio/phase-timeline.tsx` | Phase timeline visualization |
| `src/components/studio/gate-decision-panel.tsx` | Structured gate approval UI |
| `src/components/studio/studio-input-panel.tsx` | Schema-aware input routing |
| `src/components/studio/active-run-sidebar.tsx` | Run controls composition with bridge job indicator |
| `src/components/studio/bridge-required-banner.tsx` | Bridge required notification for coding phases |
| `src/components/studio/bootstrap-progress-panel.tsx` | Per-code-project bootstrap status display |
| `src/components/studio/roadmap-phase-progress.tsx` | Per-roadmap-phase sub-progress within implementation |
| `src/components/studio/redirection-controls.tsx` | User redirection action buttons |
| `src/components/studio/roadmap-artifact-renderer.tsx` | Structured roadmap artifact renderer with canonical schema support and legacy JSON fallback |
| `src/lib/skills/host/host-bridge-capability.ts` | SkillHostBridge implementation wrapping BridgeHttpClient |

---

## Approval Center

The Approval Center is a dedicated UI at `/approvals` for reviewing and acting on pending approval requests.

### Features

- **Pending approvals list** — prominent section showing unresolved requests
- **Resolved approvals** — collapsible section with historical decisions
- **Detail panel** — click any approval to see full details including the gated tool call
- **Action buttons** — Approve, Deny, or Cancel pending requests
- **Status badges** — color-coded: amber (pending), green (approved/consumed), red (denied/resume_failed), gray (cancelled)
- **Sidebar badge** — shows pending approval count in the navigation sidebar

### Change Log & Rollback

Every agent document modification is recorded in the `agentChangeLogs` table with:
- Previous and new document snapshots
- The patch applied
- Version numbers (before/after)
- Who initiated (`agent` or `user`)
- Associated run ID

The `RollbackService` can restore any document to its previous state using the latest change log entry, creating its own audit entry for the rollback.

---

## Tool System

The tool system provides governed, browser-local tool execution with manifest validation, input/output schema enforcement, network policy checking, permission awareness, and structured lifecycle events.

### Architecture

```
Runtime (tool call via ToolRegistry)
       │
       ▼
  ToolExecutor  ──→  validate input  ──→  policy check  ──→  execute  ──→  validate output  ──→  emit events
       │
       ├── ToolRegistry  ──→  register / resolve / list / summaries
       ├── validateAgainstSchema  ──→  JSON Schema subset validator
       ├── checkNetworkPolicy  ──→  URL/domain allowlist enforcement
       └── RuntimeEventBus  ──→  tool.started / tool.completed / tool.failed
```

Tools are governed capabilities — not arbitrary code execution. Every tool declares a manifest with input/output schemas, permission requirements, and network requirements. The executor validates all boundaries before and after execution.

### Built-in Tools

| Tool | Purpose | Permissions | Network |
|------|---------|-------------|---------|
| `local_datetime` | Returns current local date, time, timezone, ISO string, day of week, and Unix timestamp | None | None |
| `controlled_http_fetch` | Performs outbound HTTP GET to allowed domains with truncated response body | `network` | Domain allowlist (GET only) |
| `local_storage_inspector` | Reads permitted local app state summaries (sessions, memories, settings) | `storage` | None |

### Runtime Tools

These tools are registered per-run and provide the model with its full capability set:

| Tool | Purpose | Approval |
|------|---------|----------|
| `self_modify_document` | Update agent documents (user_model, agent_profile, identity, soul, policy, settings) | Never (blocked for boot/bootstrap) |
| `agent_read_document` | Read current contents of any modifiable agent document | Never |
| `memory_write` | Write episodic, semantic, user, or checkpoint memory | Never |
| `memory_search` | Search stored memories using semantic similarity with category/tag filters | Never |
| `skill_execute` | Execute an installed skill by ID | Never |
| `skill_list_installed` | List all installed and active skills with their inputSchema | Never |
| `skill_search_installed` | Search installed skills by name/capability/description with hybrid semantic+lexical ranking | Never |
| `skill_install` | Install a skill from a marketplace repository | Per policy |
| `skill_uninstall` | Disable and remove an installed skill | Always |
| `skill_generate_local` | Generate a new local skill from description | Never |
| `skill_update_local` | Update an existing local skill | Never |
| `marketplace_search` | Search marketplace repositories for skills | Never |
| `marketplace_get_details` | Get detailed info about a specific marketplace skill before installing | Never |
| `request_approval` | Explicitly request user approval for an action | Never |
| `conversation_compact` | Compact conversation history into checkpoint summary | Never |
| `device_request_wake_lock` | Request screen wake lock to prevent device sleep during long tasks | Never |
| `device_release_wake_lock` | Release a previously acquired screen wake lock | Never |
| `runtime_get_capability_snapshot` | Comprehensive snapshot of all capabilities: MCP servers, filesystem handles, wake lock, scheduler, tools, policy constraints. Supports skill-scoped filtering. | Never |
| `runtime_assess_long_running_risk` | Advisory tool: assess risk of long-running task and get wake lock recommendation, mitigations, and resumability notes. Does not auto-acquire wake lock. | Never |

Total: **22 tools** (3 built-in + 19 runtime)

### Tool Manifest

Every tool declares a `ToolManifest` (defined in `src/types/tool.ts`):

- `name` — lowercase snake_case identifier
- `version` — semver string (e.g. `1.0.0`)
- `inputSchema` / `outputSchema` — JSON Schema objects validated at runtime
- `permissions` — required permission types (`network`, `storage`, `vault`, `conversation`)
- `networkRequirements` — allowed URL patterns and HTTP methods
- `requiredBindings` — vault credential requirements

### ToolHandler Interface

```typescript
import type { ToolHandler } from '@/lib/tools';

const handler: ToolHandler = {
  manifest: MY_MANIFEST,
  async execute(args, context) {
    // args validated against inputSchema before this runs
    // context provides runId, executionId, policySet
    return { /* must match outputSchema */ };
  },
};
```

### ToolRegistry

```typescript
import { createToolRegistry, createLocalDatetimeHandler } from '@/lib/tools';

const registry = createToolRegistry();
registry.register(createLocalDatetimeHandler());

const tool = registry.resolveByName('local_datetime');
const summaries = registry.summaries(); // for PlannerContext.toolSummaries
```

### ToolExecutor

```typescript
import { executeTool } from '@/lib/tools';

const result = await executeTool(
  { registry, eventBus, policySet, idGen, tsGen },
  { executionId, runId, toolId: manifest.id, args: {} },
);
// result.status — 'completed' | 'failed'
// result.result — tool output (validated)
// result.error — error message on failure
// result.duration — execution time in ms
```

### Safety and Permission Model

1. **No arbitrary code execution** — tools implement a fixed `ToolHandler` interface. The runtime never evaluates dynamic code.
2. **Input validation** — all tool inputs are validated against the tool's `inputSchema` (JSON Schema) before execution.
3. **Output validation** — all tool outputs are validated against the tool's `outputSchema` after execution.
4. **Network policy** — `controlled_http_fetch` enforces a domain allowlist. Requests to non-allowed domains are blocked before any network call. `checkNetworkPolicy()` is a standalone pure function reusable outside the executor.
5. **Secret protection** — `local_storage_inspector` strips any field containing `key`, `secret`, `token`, or `password` from settings summaries. Secrets never appear in tool outputs.
6. **Policy engine integration** — the executor calls `evaluatePolicy()` before execution. Custom policy rules can block or require approval for specific tools.
7. **Lifecycle events** — every execution emits `tool.started`, then `tool.completed` or `tool.failed` through the runtime event bus, enabling UI rendering and observability.
8. **Manifest validation** — tool names must be lowercase snake_case, versions must be semver, schemas must declare `type: 'object'`. Invalid manifests cannot be registered.

### Key Tool Files

| File | Purpose |
|------|---------|
| `src/lib/tools/tool-handler.ts` | `ToolHandler` interface and `ToolExecutionContext` type |
| `src/lib/tools/validate-manifest.ts` | Structural validation of `ToolManifest` objects |
| `src/lib/tools/validate-schema.ts` | JSON Schema subset validator (type, properties, required, enum, min/max, pattern, items, additionalProperties) |
| `src/lib/tools/network-policy.ts` | Standalone URL/domain allowlist checker |
| `src/lib/tools/tool-registry.ts` | Tool registration, resolution by ID/name, planner summaries |
| `src/lib/tools/tool-executor.ts` | Orchestrates validation, policy, execution, output check, and event emission |
| `src/lib/tools/handlers/local-datetime.ts` | `local_datetime` built-in tool |
| `src/lib/tools/handlers/controlled-http-fetch.ts` | `controlled_http_fetch` built-in tool |
| `src/lib/tools/handlers/local-storage-inspector.ts` | `local_storage_inspector` built-in tool |
| `src/lib/tools/handlers/runtime/` | Runtime tool handlers (15 tools: self_modify_document, agent_read_document, memory_write, memory_search, skill_execute, skill_list_installed, skill_search_installed, skill_install, skill_uninstall, skill_generate_local, skill_update_local, marketplace_search, marketplace_get_details, request_approval, conversation_compact) |

---

## Local Skill System

Skills are TypeScript modules that execute in a sandboxed browser environment with governed host capabilities. They are not arbitrary code — the sandbox strips DOM/window/document access and enforces manifest-declared permissions for network, storage, OAuth, LLM, WASM, and browser APIs.

### Skill Model

```
SkillDraft → validate → SkillPackage (ready) → install → configured → disabled
                ↓
        validation_failed → edit → re-validate
```

Every skill has:
- **Manifest** (`SkillManifest`, schema 2.0): capabilities, required bindings, permissions, input/output JSON Schema, OAuth providers, LLM usage declarations, WASM modules, sandbox requirements, lifecycle hooks, tool declarations, view declarations
- **Module source**: TypeScript source (`moduleSource: string`) compiled to JS at execution time
- **Compiled module**: cached compiled JS (`compiledModule: string | null`)
- **Authorship**: `{ origin: 'user' | 'agent', agentRunId?: UUIDv7 }`
- **Configuration schema**: JSON Schema for user settings
- **Runtime dependencies**: tool IDs and other requirements
- **Documentation**: optional markdown docs

### Source Types

| Type | Description |
|---|---|
| `builtin` | Shipped with the application |
| `marketplace` | Installed from the marketplace |
| `local` | Created locally by the user |
| `generated` | Created by the agent at runtime |
| `private` | User-created, never exported or published |

### Lifecycle States

`draft` → `validating` → `ready` → `installed` → `configured` → `disabled` / `incompatible` / `update_available`

Validation failures return to `draft` for editing.

### Draft / Activation Flow

1. **Create draft** via `createDraft()` — sets version `0.1.0`, assigns authorship
2. **Edit draft** via `updateDraft()` — modify name, description, steps, manifest, docs
3. **Version draft** via `versionDraft()` — bump semver version
4. **Validate** via `validateSkillDraft()` — checks manifest completeness, step validity, bindings, permissions, tool existence
5. **Activate** via `activateSkill()` — validates, creates `SkillPackage` with `lifecycleState: 'ready'`, registers in `SkillRegistry`
6. **Disable/Enable** via `disableSkill()` / `enableSkill()` — toggle `disabled` ↔ `installed`

### Validation Rules

| Rule | Scope | Severity |
|---|---|---|
| Non-empty name, description, valid semver version | Top-level | Error |
| Non-empty capabilities array | Manifest | Error |
| Input/output schema have `type: "object"` | Manifest | Error |
| Non-empty scope on network permissions | Permissions | Error |
| Non-empty name, scope, description on bindings | Bindings | Error |
| Module source is non-empty and exports `execute` function | Module | Error/Warning |
| OAuth definitions have providerId, authorizationUrl, tokenUrl | OAuth | Error |
| Referenced tool exists in ToolRegistry | Tools | Warning |

### Import / Export Flow

1. **Export** via `exportSkill()` — produces `SkillExportPackage` JSON with manifest, steps, metadata. Strips config, trustMetadata, installedAt. Rejects private skills. Includes checksum.
2. **Import** via `importSkill()` — creates a new `SkillDraft` from the export package with a fresh ID, `sourceType: 'local'`, `authorship: { origin: 'user' }`.
3. **Serialize/Deserialize** via `serializeExportPackage()` / `deserializeExportPackage()` — JSON roundtrip with format version validation.

### Execution Model

Skills execute as TypeScript modules in a sandboxed environment via `executeSkillModule()`:

1. **Compile**: TypeScript source is compiled to JavaScript (type annotations stripped, imports removed, exports converted to CommonJS)
2. **Sandbox**: Module runs in `new Function()` with controlled globals — dangerous globals (window, document, XMLHttpRequest, process, require) are stripped; only safe globals (Promise, Math, JSON, crypto, URL, etc.) are available
3. **Host capabilities**: Module receives a `host` object providing governed access to:

| Capability | Interface | Governance |
|---|---|---|
| `host.llm` | `complete(purposeId, prompt, options)` | Purpose must be declared in `manifest.llmUsage`; token counting and audit events |
| `host.vault` | `resolveBinding(name)` | Binding must be declared in `manifest.requiredBindings` |
| `host.network` | `fetch(url, options)` | URL + method must match `manifest.sandbox.networkRules` |
| `host.storage` | `get/set/delete/list` | Keys scoped to `skill:{skillId}:` prefix |
| `host.oauth` | `authorize(providerId)`, `getToken(providerId)`, `refresh(providerId)`, `authStatus(providerId)` | Provider must be declared in `manifest.oauth`; browser popup flow with PKCE support |
| `host.wasm` | `instantiate(moduleId)` | Module must be declared in `manifest.wasm` |
| `host.tools` | `registerTool/callTool` | Namespaced as `skill:{name}:{toolName}` |
| `host.events` | `emitProgress/emitCustom` | Structured event emission |
| `host.log` | `info/warn/error` | Structured logging |

4. **Timeout**: Execution is race'd against a configurable timeout
5. **Dispose**: Sandbox is cleaned up after execution

#### Execution Mode Routing

Skills declare an `executionMode` in their manifest that determines runtime orchestration:

| Mode | Router Path | Description |
|------|-------------|-------------|
| `declarative` (default) | `executeSkillModule()` | Single invocation, no loop, no `host.run` |
| `flow` | `executeFlowSkill()` | Step-driven with WorkspaceRun lifecycle: pause, checkpoint, user input |
| `agentic` | `executeAgenticSkill()` | Supervised sub-run: step budgets, auto-checkpoints, role tracking |

The `routeSkillExecution()` function dispatches to the appropriate engine based on `manifest.executionMode`. Flow and agentic skills receive `host.run` with lifecycle methods (pause, requestInput, checkpoint, reportStep). Agentic skills are bounded by `agenticConfig.maxStepsPerRun` (hard limit) and `agenticConfig.defaultStepBudget` (auto-checkpoint at boundary). When `maxStepsPerRun` is `null`, the runtime applies a hard ceiling of 1000 steps (`RUNTIME_MAX_STEPS_CEILING`) to prevent runaway execution. The main runtime always remains the top-level supervisor.

Agentic skills integrate with runtime primitives through the expanded `host.workspace` API: `createArtifact` (with `createdByRole`, `parentArtifactId`, auto-populated `createdByRunId`), `updateArtifact`, `listArtifacts`, `setRole`, `setPhase`, and `attachApprovalRef`. The `WorkspaceRun` record carries `supportsBackgroundExecution` from `agenticConfig` so the scheduler and UI can make background execution decisions. Role transitions emit dedicated `run.role_changed` events alongside standard progress events for explicit auditability.

The core agent prompt (`src/lib/runtime/core-agent-prompt.ts`) includes a **Skill Execution Modes** section that teaches the main agent about all three modes, the ownership model, agentic skill supervision, user communication patterns, safe operation framing, result state handling (budget_exceeded, paused, waiting_input, timeout, failed with recovery), workspace/run semantics, timeout awareness, role-based behavior framing, and secret placeholder rules for skill bindings. The `SkillRegistry.summaries()` method exposes `executionMode`, `supportsBackgroundExecution`, `supportsRoleBasedExecution`, and `bridgeRequirement` so the agent can reason about installed skills at runtime.

### Services

| Service | File | Purpose |
|---|---|---|
| `SkillValidationService` | `src/lib/skills/skill-validation-service.ts` | Validate drafts against all rules |
| `SkillAuthoringService` | `src/lib/skills/skill-authoring-service.ts` | Create, edit, version, mark authorship, delete drafts |
| `SkillRegistry` | `src/lib/skills/skill-registry.ts` | Register/resolve active skills by ID, name, capability |
| `SkillModuleExecutor` | `src/lib/skills/skill-module-executor.ts` | Execute skill modules in sandbox with host capabilities |
| `ExecutionModeRouter` | `src/lib/skills/execution-mode-router.ts` | Route skill execution by manifest executionMode (declarative/flow/agentic) |
| `FlowExecutionEngine` | `src/lib/skills/flow-execution-engine.ts` | Step-driven flow execution with WorkspaceRun lifecycle integration |
| `AgenticExecutionEngine` | `src/lib/skills/agentic-execution-engine.ts` | Supervised agentic sub-run with step budgets, checkpoints, role tracking |
| `ExecutionSignals` | `src/lib/skills/execution-signals.ts` | Sentinel errors for pause/input/budget control flow in flow/agentic engines |
| `SkillLifecycleService` | `src/lib/skills/skill-lifecycle-service.ts` | Activate, disable, enable skills |
| `SkillImportExportService` | `src/lib/skills/skill-import-export-service.ts` | Export/import JSON packages |
| `SkillCompatibilityService` | `src/lib/skills/skill-compatibility-service.ts` | Check environment compatibility |
| `SkillGenerationService` | `src/lib/skills/skill-generation-service.ts` | LLM-driven skill generation with OAuth provider resolution and conversational fallback |
| `OAuthProviderResolutionService` | `src/lib/skills/oauth-provider-resolution-service.ts` | Well-known OAuth provider registry (15 providers), enrichment of incomplete OAuth manifests, user question generation |
| `SkillUpdateService` | `src/lib/skills/skill-update-service.ts` | LLM-driven skill updates with manifest preservation |
| `RuntimeAdapters` | `src/lib/skills/runtime-adapters.ts` | In-memory storage, persistent OAuth token store (IndexedDB + vault encryption), WASM cache, browser OAuth flow initiator |
| `BrowserOAuthFlowInitiator` | `src/lib/skills/oauth/browser-oauth-flow-initiator.ts` | Popup-based OAuth authorization_code flow with PKCE, state validation, token exchange, named primitives (`prepareOAuthFlow`, `openOAuthPopup`, `exchangeCodeForTokens`, `abortFlow`) |
| `PKCE Utilities` | `src/lib/skills/oauth/pkce.ts` | Code verifier/challenge generation (SHA-256 + base64url), state parameter generation |
| `OAuthErrors` | `src/lib/skills/oauth/oauth-errors.ts` | Typed domain error classes for all OAuth failure modes |
| `OAuthGuards` | `src/lib/skills/oauth/oauth-guards.ts` | Static guardrails preventing redirect_uri misuse (`assertNotRedirectUri`) |
| `OAuthEnvironment` | `src/lib/skills/oauth/oauth-environment.ts` | Environment detection and capability enforcement (production/dev/server/test) |
| `OAuthMessageValidation` | `src/lib/skills/oauth/oauth-message-validation.ts` | Structured postMessage payload validation (`parseOAuthCallbackMessage`) |
| `OAuthFlowSession` | `src/lib/skills/oauth/oauth-flow-session.ts` | Pending flow session storage (in-memory and sessionStorage-backed) |

### OAuth Browser Flow

Skills that declare OAuth providers in their manifest (`manifest.oauth[]`) can request authorization via `host.oauth.authorize(providerId)`. The flow works as follows:

1. **Initiation**: `authorize()` validates the provider against the manifest, resolves the `clientId` from vault bindings via `resolveBinding()` (vault-management-service), generates a cryptographic `state` parameter and optional PKCE `code_verifier`/`code_challenge` (SHA-256/S256), then opens a popup window to the provider's authorization URL. If the popup is blocked by the browser, the flow fails immediately with `OAuthPopupBlockedError`.
2. **Callback**: The provider redirects to `/oauth/callback[/provider]` (an optional catch-all Next.js route at `src/app/oauth/callback/[[...slug]]/page.tsx`) which reads the `code`/`state`/`error`/`iss`/`session_state` from the URL, posts them back to the opener via `window.postMessage` (origin-validated), then closes. In same-window redirect mode (when no opener exists but a pending flow session is stored in `sessionStorage`), the callback dispatches a `CustomEvent('oauth-callback-received')` instead.
3. **Message validation**: Incoming `postMessage` payloads are validated by `parseOAuthCallbackMessage()` which enforces structured shape: `type === 'oauth_callback'`, non-empty string `state`, optional string `code`/`error`/`errorDescription`/`iss`. Invalid messages are silently ignored.
4. **Token exchange**: The initiator validates the `state`, sends a POST to the provider's `tokenUrl` with the authorization code, client credentials, and PKCE verifier, then returns the `SkillOAuthTokenResult` (`accessToken`, `refreshToken?`, `expiresAt`). A static guardrail (`assertNotRedirectUri`) verifies the token exchange target is NOT a redirect URI before every request.
5. **Persistence**: Tokens are encrypted at rest using AES-GCM via the vault's derived key and stored in IndexedDB (`oauthTokens` table) via `createPersistentOAuthTokenStore()`. Token stores are scoped per skill ID. Subsequent calls to `getToken()` return the stored token, auto-refresh if expired with a refresh token, or auto-trigger `authorize()` if no token exists or the token is expired without a refresh token. Tokens survive page reloads.
6. **Security**: PKCE (RFC 7636) is used when `pkceRequired: true` in the manifest. State parameters prevent CSRF. Popup close and 5-minute timeout prevent orphaned flows. Origin validation on `postMessage` prevents cross-origin attacks.
7. **Binding resolution**: Both `ChatRuntimeRunner` and `SkillStore` resolve `clientIdBinding` and `clientSecretBinding` through `resolveBinding()` from `vault-management-service.ts`, which validates the credential binding against the vault, checks domain/tool allowlists, and decrypts the secret. The vault must be unlocked for OAuth to work.
8. **UI authorization**: The `SkillSetupCard` (shown in chat when a skill requires bindings) includes an "Authorize [Provider]" button for each OAuth provider declared in the manifest. The button is disabled until the provider's credential bindings (client ID/secret) are configured, then enabled for the user to explicitly trigger the OAuth popup. The `skill.setup.required` event payload now includes `oauthProviders` alongside `requiredBindings`.

The scheduler runtime uses a non-interactive fallback (`createPendingOAuthFlowInitiator`) that throws a descriptive error since popup OAuth is not possible without a browser window.

### OAuth Architectural Invariants

**Critical rule**: In production browser mode, the `redirect_uri` is a browser navigation target — the app captures the OAuth redirect when the browser lands on the callback URL. The app MUST NEVER perform an HTTP request to the `redirect_uri` itself. Token exchange happens against the provider's `tokenUrl` only.

**Typed errors**: All OAuth failure modes use structured error classes extending `OAuthDomainError` (in `src/lib/skills/oauth/oauth-errors.ts`):

| Error | Code | When |
|---|---|---|
| `OAuthPopupBlockedError` | `OAUTH_POPUP_BLOCKED` | Browser blocks popup |
| `OAuthPopupClosedError` | `OAUTH_POPUP_CLOSED` | User closes popup |
| `OAuthProviderReturnedError` | `OAUTH_PROVIDER_RETURNED_ERROR` | Provider returns error (access_denied, etc.) |
| `OAuthCallbackMissingCodeError` | `OAUTH_CALLBACK_MISSING_CODE` | Callback lacks authorization code |
| `OAuthTokenExchangeError` | `OAUTH_TOKEN_EXCHANGE_FAILED` | Token exchange HTTP failure |
| `OAuthFlowTimeoutError` | `OAUTH_FLOW_TIMEOUT` | 5-minute timeout |
| `OAuthRedirectMisuseError` | `OAUTH_REDIRECT_MISUSE` | Code attempts to HTTP-fetch a redirect URI |
| `OAuthProviderNotDeclaredError` | `OAUTH_PROVIDER_NOT_DECLARED` | Provider not in manifest |
| `OAuthNoRefreshTokenError` | `OAUTH_NO_REFRESH_TOKEN` | Refresh attempted without refresh token |
| `OAuthUnsupportedEnvironmentError` | `OAUTH_UNSUPPORTED_ENVIRONMENT` | Environment doesn't support required capability |

**Environment model** (`src/lib/skills/oauth/oauth-environment.ts`): Detects `browser-production`, `browser-development`, `server`, or `test` environments. Production browser mode forbids localhost redirect URIs. Server mode forbids popup flows.

**Static guardrails** (`src/lib/skills/oauth/oauth-guards.ts`): `assertNotRedirectUri(url)` throws `OAuthRedirectMisuseError` if a URL matches `/oauth/callback` patterns, preventing future regressions where code might fetch a redirect URI.

**Flow session storage** (`src/lib/skills/oauth/oauth-flow-session.ts`): Manages pending flow state (state, PKCE verifier, provider, definition) with in-memory (popup mode) and `sessionStorage`-backed (same-window redirect fallback) implementations.

**Manifest extensions**: `SkillOAuthDefinition` supports optional fields: `redirectMode` (`popup` | `same-window`), `supportedEnvironments`, `responseMode` (`query` | `fragment`), `clientAuthenticationMethod` (`client_secret_post` | `client_secret_basic` | `none`).

---

## Marketplace System

The marketplace is **repository-based**: the source of truth for available skills is the content and metadata of Git repositories, not a central API. One official GitHub repository exists by default. Users may add third-party repositories. Local skill usage never depends on marketplace availability.

### Repository Sources

| Concept | Description |
|---|---|
| **Official repository** | `https://github.com/os-loop-ai/marketplace` — default source, always present, cannot be removed. |
| **Custom repositories** | Users can add third-party Git repository URLs as additional skill sources. |
| **Source management** | Each source can be enabled or disabled. Disabled sources are excluded from search. |
| **Stored in** | `repositorySources` table in IndexedDB (Dexie), schema version 10. Keyed by `id`. |

### Skill Repository Folder Structure

Each skill in a marketplace repository lives in its own folder:

```
skill-name/
  manifest.json         — SkillManifest (schema 2.0): capabilities, permissions, bindings, OAuth, LLM usage, WASM, sandbox, tools, views
  module.ts             — TypeScript module source with execute(args, host) entry point
  docs.md               — documentation
  config-schema.json    — optional JSON Schema for configuration
  assets/               — optional static assets
```

**No `package.json`. Skills are source-first browser-executed TypeScript modules, not npm packages.**

### Reuse-Before-Generate Policy

The runtime follows a strict resolution order when a task needs a skill:

1. **Search installed skills** — check the local `SkillRegistry` for matching capabilities.
2. **Search enabled marketplace repositories** — if no installed skill matches, query all enabled repository sources (official and custom). The runtime does not assume a single marketplace API; it aggregates results from every enabled `MarketplaceRepositorySource`, sorted by priority. Each source's query status (`success` / `error` / `disabled`) is tracked in `sourcesSummary` on the search result.
3. **Evaluate compatibility and trust** — each repository skill reference carries a `compatibility` report (compatible / partially_compatible / incompatible) and a `trust` report (official status, stars, security audit, commit recency). The agent uses these signals to decide whether to install.
4. **Install from repository** — if a suitable repository skill exists, the agent calls the `skill_install` tool with `sourceRepositoryId` and `skillSlug`. The runtime creates an install plan, evaluates compatibility, auto-approves, fetches artifacts, and registers the skill in the local `SkillRegistry`. All install events carry full repository provenance (`sourceRepositoryId`, `sourceRepositoryUrl`).
5. **Generate locally (fallback)** — only if the marketplace returns no results (or all repositories are unreachable), generate a new local skill. The `skill.generate.started` event includes `fallbackAfterSearch: true` when generation follows an empty marketplace search, enabling UI to distinguish intentional generation from fallback.

This policy is enforced at the planner context level. Repository unavailability triggers graceful degradation (empty results with error status in `sourcesSummary`), allowing the runtime to fall through to local generation.

#### Runtime Marketplace Tool Flow

```
LLM → marketplace_search tool call
  ↓
Runtime queries all enabled repository sources via MarketplaceRepositoryAdapter
  ↓
Results aggregated with per-source status (sourcesSummary)
  ↓
marketplace.search.completed event emitted (includes sourcesSummary)
  ↓
Results fed back to LLM (shouldContinueLoop = true)
  ↓
LLM decides: skill_install (with sourceRepositoryId) OR skill_generate_local (fallback)
  ↓
If install → create plan, evaluate compatibility/trust, install, register in SkillRegistry
If generate → local skill creation (fallbackAfterSearch = true if preceded by empty search)
  ↓
Result fed back to LLM → finalize_run or continue
```

The runtime runners (`ChatRuntimeRunner`, `SchedulerRuntimeRunner`) accept an optional `repositoryAdapter` dependency. When provided (e.g., `createOfficialGitHubMarketplaceAdapter()`), marketplace searches query real repository sources. When omitted, they fall back to `createNoopRepositoryAdapter()` which returns empty results, preserving local-only operation.

### Repository Adapter Boundary

All marketplace communication goes through a `MarketplaceRepositoryAdapter` interface (`src/lib/marketplace/marketplace-repository-adapter.ts`). The adapter operates against Git repository content:

- `listSkills(repoUrl)` — list all skill folders in a repository
- `getSkillManifest(repoUrl, skillName)` — read manifest.json
- `resolveSkillModuleSource(repoUrl, skillName)` — read module.ts
- `getSkillDocs(repoUrl, skillName)` — read docs.md
- `fetchSkillArtifacts(repoUrl, skillName, version)` — download all artifacts for installation
- `getRepositoryMetadata(repoUrl)` — fetch repository metadata (stars, last commit)

Next.js API routes may exist as optional caching/proxy helpers (e.g., for GitHub API rate limiting) but are never the conceptual source of truth. Tests use a configurable stub adapter.

### GitHub Repository Adapter Layer

The concrete adapter implementation lives in `src/lib/marketplace/github/` and reads skills directly from GitHub repositories via HTTP:

| Component | File | Responsibility |
|---|---|---|
| `MarketplaceGitSourceAdapter` | `marketplace-git-source-adapter.ts` | Core `MarketplaceRepositoryAdapter` implementation — composes URL parser, index resolver, and manifest resolver |
| `OfficialGitHubMarketplaceAdapter` | `official-github-marketplace-adapter.ts` | Factory for the official `os-loop-ai/marketplace` repository |
| `CustomGitRepositoryMarketplaceAdapter` | `custom-git-repository-marketplace-adapter.ts` | Factory for third-party GitHub repositories |
| `MarketplaceRepositoryIndexResolver` | `marketplace-repository-index-resolver.ts` | Discovers skills in a repository (fast path via `index.json`, fallback via GitHub Contents API) |
| `MarketplaceSkillManifestResolver` | `marketplace-skill-manifest-resolver.ts` | Fetches `manifest.json`, `module.ts`, `docs.md`, `config-schema.json` from skill folders |
| `MarketplaceRepositorySearchService` | `marketplace-repository-search-service.ts` | Pure in-memory search across resolved repository indices |
| `GitHubHttpClient` | `github-http-client.ts` | Abstracted HTTP client — injectable `fetch`, auth token support, timeout, typed errors |
| `GitHubUrlParser` | `github-url-parser.ts` | Parses GitHub URLs into `{ owner, repo, branch, skillsDirectory }` coordinates |

**Folder-per-skill discovery model**: Each marketplace repository contains a top-level `skills/` directory. Each subdirectory is a skill folder containing declarative artifacts:

```
marketplace-repo/
  skills/
    index.json              ← optional fast-path skill index
    summarize-text/
      manifest.json         ← required (name, description, version, capabilities, permissions, schemas)
      module.ts              ← TypeScript runtime module (compiled to JS in sandbox)
      docs.md               ← optional documentation
      config-schema.json    ← optional configuration JSON Schema
      assets/               ← optional static assets
```

**Index resolution strategy**:
1. Try `skills/index.json` via raw.githubusercontent.com (fast path, single request)
2. Fall back to GitHub Contents API directory listing + per-folder `manifest.json` fetch

**URL construction**:
- Raw content: `https://raw.githubusercontent.com/{owner}/{repo}/{branch}/skills/{slug}/manifest.json`
- Contents API: `https://api.github.com/repos/{owner}/{repo}/contents/skills?ref={branch}`
- Repo metadata: `https://api.github.com/repos/{owner}/{repo}`

**Source-first artifact model**: Skills are browser-executed TypeScript modules, not npm packages. No `package.json` is required. The `manifest.json` defines capabilities, permissions, OAuth, LLM usage, WASM, and schemas. The `module.ts` contains the TypeScript source with an `execute(args, host)` entry point.

**Official vs custom repository handling**: Both use the same underlying `MarketplaceGitSourceAdapter`. The official factory pre-configures defaults for `os-loop-ai/marketplace`. Custom factories accept arbitrary GitHub URLs with optional auth tokens for private repositories.

**Degradation behavior**:
- Optional artifacts (`module.ts`, `docs.md`, `config-schema.json`) return graceful defaults (empty module, null) on 404
- Index resolution falls back from `index.json` to Contents API on 404
- Repository metadata returns `{ stars: null, lastCommitAt: null }` when the GitHub API is unreachable
- The existing `searchRepositories()` in `marketplace-service.ts` skips unreachable repositories via try/catch per source
- All HTTP errors surface as typed `GitHubFetchError` with status and URL for diagnosability

### Trust and Compatibility

Before installation, the system evaluates compatibility and trust:

| Report | Fields | Purpose |
|---|---|---|
| `MarketplaceCompatibilityReport` | `status`, `warnings`, `blockers` | Checks required tools and runtime capabilities |
| `TrustMetadata` | `repositoryStars`, `lastCommitAt`, `isOfficial`, `securityStatus` | Repository-derived trust signals |

Compatibility checks reuse the existing `checkSkillCompatibility()` service. Missing required tools produce blockers (incompatible). Unknown runtime requirements produce warnings (partially compatible). Installation is blocked when blockers exist.

Trust is derived from repository metadata (stars, last commit date, official flag), not from central API metrics.

### Marketplace Operations

| Operation | Service Method | Description |
|---|---|---|
| Search | `searchRepositories()` | Aggregated relevance-ranked search across enabled repository sources with provenance |
| Install from repo | `installFromRepository()` | Source-aware, approval-validated install from a specific repository source |
| Check compatibility | `evaluateCompatibility()` | Local environment check |
| Fork | `forkSkill()` | Create editable local `SkillDraft` copy with `forkedFrom` origin metadata |
| Export artifact | `exportAsRepositoryArtifact()` | Export as repository-compatible folder structure |
| Check updates | `checkForRepositoryUpdates()` | Compare installed skills against source repositories |
| Disable | `disableMarketplaceSkill()` | Set disabled state, unregister from registry |
| Source management | `addRepositorySource()`, `removeRepositorySource()`, etc. | CRUD for repository sources |

Additional operations: `createRepositoryInstallPlan()`, `updateFromRepository()`, `preparePublicationPayload()`.

### Aggregated Repository Search

`searchRepositories()` queries all enabled repository sources and merges results into a single ranked list with full provenance:

1. **Aggregation**: All enabled sources are queried in priority order. Disabled sources are excluded from search but tracked in `sourcesSummary`. Errored sources are skipped gracefully and reported as `status: 'error'` with the error message.
2. **Relevance ranking**: Results are scored by match quality — exact name match (tier 0) > name-contains match (tier 100) > description-only match (tier 200). Within the same relevance tier, source priority acts as a tiebreaker (lower priority number = higher rank).
3. **Provenance preservation**: If the same skill slug exists in multiple repositories, all instances appear as separate results with distinct `sourceRepositoryId`, `sourceRepositoryLabel`, and `sourceRepositoryUrl`. Results are never deduplicated across sources — the user chooses which source to install from.
4. **Lightweight compatibility**: When a repository skill entry includes `compatibilityRequirements`, a lightweight compatibility check runs against the local tool registry at search time. Otherwise `compatibility` remains `null` until install plan creation.
5. **Source summary**: `MarketplaceSearchResult.sourcesSummary` reports per-source query status (`success` / `error` / `disabled`) with result counts and optional error messages, enabling the UI to display "searched N sources, M unavailable".

### Source-Aware Install Flow

Installation resolves a skill from a **specific repository source**, not from a global registry:

1. Resolve the `MarketplaceRepositorySource` by `sourceRepositoryId` — fail if source not found
2. Fetch skill artifacts from the source repository via the repository adapter (declarative artifacts, no `package.json`)
3. Evaluate compatibility — reject if incompatible
4. Validate approval — reject if required permissions or bindings are not acknowledged
5. Build trust report from repository metadata (stars, last commit, official flag)
6. Create `SkillPackage` with `sourceType: 'marketplace'`, `sourceRepositoryUrl` set to the source's `remoteUrl`
7. Create `InstalledSkillRecord` preserving full origin metadata: `sourceRepositoryId`, `sourceRepositoryUrl`, `skillSlug`
8. Register in `SkillRegistry` — skill is now available for runtime use

**Local independence**: Once installed, the skill runs entirely from local data. If the source repository becomes unavailable, the installed skill continues to work. Update checks degrade gracefully (skip unreachable sources).

### Source-Aware Update Flow

Update checks compare the installed skill against its **original source repository**:

1. Look up the `InstalledSkillRecord` to find `sourceRepositoryUrl` and `skillSlug`
2. Fetch latest artifacts from that specific repository URL
3. Compare version — if newer, mark `SkillPackage.lifecycleState` as `update_available`
4. On user-initiated update, replace package artifacts and create a `SkillUpdateRecord` preserving `sourceRepositoryId` and `sourceRepositoryUrl`

### Source-Aware Fork Flow

Forking converts an installed marketplace skill into an independently editable local draft while preserving origin metadata:

1. Load the installed `SkillPackage`
2. Look up the `InstalledSkillRecord` to resolve origin metadata
3. Create a `SkillDraft` with `sourceType: 'local'` and `authorship: { origin: 'user' }`
4. Set `forkedFrom: { sourceRepositoryId, sourceRepositoryUrl, skillSlug, originalVersion }` — preserving where the skill came from
5. Preserve manifest, steps, config schema
6. The fork is independent — marketplace updates do not affect it, and the draft can be freely edited

For non-marketplace skills (local, builtin), `forkedFrom` is set to `null`.

### Tool Handler Integration

Marketplace operations are registered as tool handlers in the `ToolRegistry`. The `marketplace_search` and `skill_install` tools handle search and installation respectively. Search results include repository provenance (`sourceRepositoryId`, `sourceRepositoryUrl` per result) and aggregated source status (`sourcesSummary`). Install results include full provenance. After marketplace search or skill install, the runtime loop continues to the next iteration, allowing the agent to use newly available skills. The runtime tracks whether the most recent search returned empty, and sets `fallbackAfterSearch: true` on subsequent `skill.generate.started` events.

### Services

| Service | File | Purpose |
|---|---|---|
| `MarketplaceRepositoryAdapter` | `src/lib/marketplace/marketplace-repository-adapter.ts` | Interface for repository-based marketplace operations |
| `MarketplaceGitSourceAdapter` | `src/lib/marketplace/github/marketplace-git-source-adapter.ts` | Concrete GitHub adapter implementing the interface |
| `OfficialGitHubMarketplaceAdapter` | `src/lib/marketplace/github/official-github-marketplace-adapter.ts` | Factory for official marketplace repository |
| `CustomGitRepositoryMarketplaceAdapter` | `src/lib/marketplace/github/custom-git-repository-marketplace-adapter.ts` | Factory for third-party repositories |
| `MarketplaceRepositoryIndexResolver` | `src/lib/marketplace/github/marketplace-repository-index-resolver.ts` | Skill discovery from repository contents |
| `MarketplaceSkillManifestResolver` | `src/lib/marketplace/github/marketplace-skill-manifest-resolver.ts` | Artifact resolution from skill folders |
| `MarketplaceRepositorySearchService` | `src/lib/marketplace/github/marketplace-repository-search-service.ts` | In-memory search across resolved indices |
| `MarketplaceService` | `src/lib/marketplace/marketplace-service.ts` | Core marketplace operations (search/install/update/fork/export) |
| `MarketplaceHandler` | `src/lib/marketplace/marketplace-handler.ts` | Runtime tool handler integration |
| `RepositorySourceManager` | `src/lib/marketplace/repository-source-manager.ts` | CRUD for marketplace repository sources |


---

## SkillWorkspace

SkillWorkspace is a runtime primitive for skills that need persistent, multi-instance stateful contexts. It is owned by the runtime, not by the skill implementation.

### Key Concepts

- A skill may have zero, one, or many workspaces
- Workspaces are optional — many skills do not need them
- Manifests declare workspace support via `workspaceSupport: 'none' | 'optional' | 'required'`
- Workspace state is structured runtime data, not chat-history-only state
- Workspaces are inspectable and resumable

### Data Model

- `SkillWorkspace` — persistent named instance with status, metadata, state, currentPhase, currentRole
- `SkillWorkspaceArtifact` — structured artifact with review/approval status
- `SkillWorkspaceApprovalRef` — links a workspace to an approval request

### Runtime Operations

All operations are browser-side via `SkillWorkspaceOperations` interface:

`create`, `list`, `get`, `update`, `archive`, `pause`, `resume`, `setCurrentPhase`, `setCurrentRole`, `listArtifacts`, `createArtifact`, `updateArtifact`, `listApprovalRefs`, `attachApprovalRef`

### Tool Handler

The `workspace_manage` runtime tool exposes all 14 workspace operations to the agent via an action-discriminated interface (same pattern as `scheduler_manage`). Registered automatically in `registerDefaultTools` when the three workspace repositories are available.

### Current Workspace Context

`ToolExecutionContext` includes an optional `workspaceId` field, allowing tool handlers to know which workspace is active during execution. This is runtime state, not chat-history inference.

### Files

| Path | Purpose |
|------|---------|
| `src/types/skill-workspace.ts` | Domain types |
| `src/types/skill-workspace-operations.ts` | Operations contract interface |
| `src/lib/skill-workspace/skill-workspace-service.ts` | Service implementation |
| `src/lib/db/repositories/skill-workspace*.repository.ts` | Dexie persistence |
| `src/lib/db/records/skill-workspace-records.ts` | DB record types |
| `src/lib/db/mappers/skill-workspace.mapper.ts` | Record ↔ domain mappers |
| `src/lib/tools/handlers/runtime/workspace-manage.ts` | Runtime tool handler |

---

## Skills UI

The skills UI is accessible via the `/skills` route and the sidebar navigation. It uses a single-page, right-panel detail architecture with three left-panel tabs and a mode-aware detail pane.

### Installed Skills View

Lists installed packages with lifecycle state badges (`installed`, `configured`, `disabled`, `update_available`, `incompatible`). Selecting a package opens a package detail surface on the right with:
- action bar (disable/enable, export, fork-to-local where supported)
- trust metadata and compatibility status
- update indicator when `latestVersion` differs
- **vault binding setup status**: for skills with `requiredBindings`, shows per-binding status (configured/missing/optional) with color indicators. Missing required bindings display a warning. "Configure" button opens a dialog to create a new secret or bind an existing one directly from the skill detail panel.
- **expandable module source viewer**: inline code preview with line numbers and an "Expand" button that opens a full-screen modal for easier code review
- setup/configuration form when the package defines `configSchema`

### Local Drafts View

Lists all drafts and local packages. Filter tabs: All, Drafts, Active, Generated. Each card shows name, version, source type, and lifecycle badge. Draft badges are now driven by validation outcome (`draft`, `validation_failed`, `ready`) so invalid drafts are visible directly in the list.

### Skill Detail / Editor View

Selected draft opens in the right detail panel:
- **Header**: name, description, version fields with inline editing
- **Manifest**: capabilities (tag input), permissions (list editor), input/output JSON Schema (textareas), compatibility requirements
- **Steps**: visual step list with add/remove, per-step forms for all 6 step types (tool_call, llm_call, condition, loop, invoke_skill, return)
- **Config Schema**: JSON textarea with parse-on-blur validation
- **Validation Panel**: structured issues including section and path targeting (metadata/manifest/steps/config)
- **Test Execution Panel**: structured run feedback with status, duration, and per-step result rows

### Marketplace View

The marketplace panel includes a collapsible **Repository Sources** section that shows all configured sources with a "Sources (N)" toggle indicating how many are enabled:

- **Official source**: Always present, labeled "Official OS Loop AI", with an "Official" badge. Cannot be removed.
- **Custom sources**: Users can add third-party repositories via URL + label. Each custom source has an enable/disable toggle and a remove button.
- **Add repository form**: URL input, label input, and "Add" button to register new custom sources.

Marketplace search results render below, aggregated from all enabled repository sources. Each result card shows:
- skill title, version, publisher name
- **repository provenance** — "from {sourceRepositoryLabel}" (e.g., "from Official OS Loop AI" or "from My Custom Repo")
- official badge when the skill comes from the official repository

Selecting a result loads a marketplace detail surface on the right with:
- repository provenance (source label and URL link)
- **TrustBadge** with trust signals from the install plan (verified, official, stars, security status)
- compatibility summary (warnings, blockers)
- required permissions
- required bindings
- Install button
- **Fork to Local** button (installs then creates an editable local draft)

The install confirmation dialog also shows source repository label and trust badge.

### Skill Execution / Test View

Embedded in the draft editor panel:
- JSON args input form
- "Test Run" button triggers `executeSkill` on the draft's steps
- Structured results: overall status badge (completed/failed/timeout), per-step results table (index, type, duration, result/error), total duration

---

## Skill Builder UX

### Create → Edit → Validate → Activate Flow

1. **Create**: "Create Skill" button opens dialog with name/description fields. Creates draft with default return step.
2. **Edit**: Inline editing of manifest fields, execution steps, and config schema. Changes persist on blur.
3. **Validate**: "Validate" runs `validateSkillDraft`. Results render as structured issues with:
   - severity (`error` / `warning`)
   - section targeting (`metadata`, `manifest`, `steps`, `config`)
   - path targeting (for example `manifest.capabilities`, `steps[0].toolId`)
4. **Activate**: "Activate" button calls `activateSkill`. Only succeeds for valid drafts. Creates a `SkillPackage` with `ready` state and registers in `SkillRegistry`.
5. **Export**: Serializes activated package to JSON with copy-to-clipboard.
6. **Import**: File upload (browse or drag-and-drop) or paste JSON. Shows a preview card (name, version, author, capabilities, bindings count) before importing. Structured validation error messages for invalid JSON, wrong format version, or missing fields.

### State Distinction

UI clearly distinguishes lifecycle states via color-coded badges:
- `draft` (gray) → `validation_failed` (red) → `ready` (green) → `installed` (green) → `disabled` (yellow) → `update_available` (orange)

Invalid drafts show red validation-failed badges in the list and validation detail in the right panel.

### Setup / Configuration Flow

When an installed package has `configSchema`, the package detail panel renders a schema-driven setup form (object properties with support for string/number/boolean/enum, defaults, and required validation).  
Saving valid config persists `pkg.config` and promotes lifecycle state to `configured`.

---

## Marketplace UX

### Repository Sources Management

The marketplace UI surfaces repository source management directly to the user:

- **Official repository** (`https://github.com/os-loop-ai/marketplace`) is always present and cannot be removed. Bootstrapped automatically on first load.
- **Custom repositories**: Users add third-party Git repositories by URL. Custom sources default to `trustMode: 'manual_review'` and `priority: 100`.
- **Enable/disable**: Each custom source can be toggled. Disabled sources are excluded from search. The "Sources (N)" button in the marketplace panel shows the enabled count.
- **Remove**: Custom sources can be removed. Official source is protected.
- **Graceful degradation**: When a repository source is unreachable, the UI shows "N unavailable" in the source summary. Search results from other sources still display.

### Browse & Search

Search input queries all enabled repository sources via the repository adapter. Results display as selectable cards showing title, version, publisher, **source provenance** ("from {sourceRepositoryLabel}"), and official badge. Empty results show a clear empty state. The noop adapter returns empty results for offline mode.

### Marketplace Detail + Install Flow

Selecting a marketplace skill loads detail and install plan data in the right panel. The detail view shows:
- Source repository label and URL
- TrustBadge (verified, official, stars, security status)
- Compatibility report with warnings/blockers
- Required permissions and bindings
- Install and Fork to Local buttons

Install triggers: artifact download from the source repository, compatibility check, approval mapping, local package creation (`installed` with `sourceRepositoryUrl`), registration, and `InstalledSkillRecord` persistence (with `sourceRepositoryId`, `sourceRepositoryUrl`, `skillSlug`).

The install confirmation dialog includes source repository label and trust badge for informed consent.

### Fork to Local

"Fork to Local" in the marketplace detail view first installs the skill, then creates an editable `SkillDraft` from the installed package, with `sourceType: 'local'` and `authorship: { origin: 'user' }`. The fork appears in the My Skills tab ready for editing. Fork origin metadata is preserved for provenance tracking.

### Trust, Compatibility, and Update State

Installed/package detail surfaces show:
- **Trust badge**: verified icon, repository stars, security status (audited/unaudited/flagged), official badge
- **Compatibility indicator**: compatible (green), partially compatible (yellow), incompatible (red) with warning/blocker lists
- **Update indicator**: version diff badge with "Update" button when `update_available`

---

## Wake Lock & Resumable Execution

### Wake Lock Management

The wake lock capability prevents the device from sleeping during long-running agent operations using the Screen Wake Lock API.

- **Location:** `src/lib/capabilities/wake-lock/`
- **Agent-controlled:** The agent decides when to acquire/release via `device_request_wake_lock` and `device_release_wake_lock` tools
- **Auto-reacquire:** When a tab loses visibility then returns, the lock is automatically reacquired
- **Auto-release:** Terminal run events (`run.completed`, `run.failed`, `run.cancelled`, `run.interrupted`) trigger automatic release
- **Not guaranteed:** All runs are resumable regardless of wake lock status

### Run Resume from Checkpoint

Interrupted runs can be automatically resumed from their last checkpoint on app boot.

- **Detection:** `recoverOrphanedState()` in `recovery-service.ts` marks running/waiting_tool runs as interrupted and classifies them
- **Auto-resume:** Runs classified as `resumable` are automatically resumed via `resumeRunFromCheckpoint()` using the `'recovery'` trigger
- **Checkpoint validation:** Only `pre_llm_call` and `post_tool_result` phases with valid system prompts and accumulated messages are safe for resume

### Events

| Event | Payload |
|-------|---------|
| `wake_lock.acquired` | `{ runId }` |
| `wake_lock.released` | `{ runId, reason }` — reason: `explicit`, `system`, `visibility`, `run_completed` |
| `wake_lock.rejected` | `{ runId, error }` |
| `wake_lock.reacquired` | `{ runId }` |

### RunMetadata

`AgentRun` now includes an optional `metadata?: RunMetadata` field:

```typescript
interface RunMetadata {
  estimatedDuration?: number;       // ms
  requiresLongRunning?: boolean;
  wakeLockAcquired?: boolean;
}
```

The `shouldSuggestWakeLock()` helper returns true when `estimatedDuration > 60s` or `requiresLongRunning === true`.

## Filesystem Capability

The filesystem capability enables the agent and skills to read/write files on the user's machine via the browser File System Access API.

### Architecture

- **FileSystemCapabilityProvider** (`src/lib/capabilities/filesystem/`) — orchestrates picker dialogs, handle storage, permission flow, read/write operations
- **HandleStore** — `filesystemHandles` table in IndexedDB stores `FileSystemHandle` objects via structured clone, scoped per skill via `grantedToSkillIds`
- **PermissionManager** — wraps `handle.queryPermission()` / `handle.requestPermission()`, revalidates before every I/O
- **Agent Tools** — 4 tools exposed to the agent: `filesystem_open_file`, `filesystem_open_directory`, `filesystem_read_file`, `filesystem_write_file`

### Security Model

- Skills declare `filesystem.*` capabilities in their manifest
- Every handle tracks which skills have access (`grantedToSkillIds`)
- Cross-skill access is denied with `FilesystemAccessDeniedError`
- Raw `FileSystemHandle` objects never leave the provider boundary
- All external interfaces use opaque `handleId` strings

### Events

| Event | Payload | Purpose |
|---|---|---|
| `filesystem.permission_required` | `handleId`, `handleName`, `skillId`, `mode` | Permission lost or denied — UI should prompt user |
| `filesystem.handle_missing` | `handleId`, `skillId`, `operation` | Handle not found in store |

### Key Files

| Path | Purpose |
|---|---|
| `src/types/filesystem.ts` | Domain types |
| `src/lib/capabilities/filesystem/` | Provider, permission manager, errors |
| `src/lib/tools/handlers/runtime/filesystem-*.ts` | 4 agent tool handlers |
| `src/lib/skills/host/host-filesystem-capability.ts` | Skill host capability |
| `src/lib/db/repositories/filesystem-handle.repository.ts` | Dexie repository |

---

## MCP (Model Context Protocol) Client

Full MCP client support allows the agent to dynamically discover and invoke tools exposed by external MCP servers via browser-compatible transports (Streamable HTTP and SSE).

### Architecture

```
Settings UI → McpRegistry → McpConnectionManager → MCP SDK Client
                                    ↓
                         McpToolBridge → ToolRegistry
                                    ↓
                         Agent Runtime (tool calls)
                                    ↓
                         Policy Engine + Audit (event bus)
```

### Key Components

| Component | File | Purpose |
|-----------|------|---------|
| `McpRegistry` | `src/lib/mcp/registry/mcp-registry.ts` | Server config CRUD (persisted to IndexedDB) |
| `McpConnectionManager` | `src/lib/mcp/connection-manager/mcp-connection-manager.ts` | Connection lifecycle, capability discovery, reconnection |
| `McpTransportFactory` | `src/lib/mcp/connection-manager/mcp-transport-factory.ts` | Creates StreamableHTTP or SSE transports |
| `McpToolManifestConverter` | `src/lib/mcp/bridge/mcp-tool-manifest-converter.ts` | Converts MCP tools to `ToolManifest` |
| `McpToolHandlerFactory` | `src/lib/mcp/bridge/mcp-tool-handler-factory.ts` | Creates `ToolHandler` wrapping MCP `callTool` |
| `McpToolRegistrar` | `src/lib/mcp/bridge/mcp-tool-registrar.ts` | Bulk registers MCP tools into `ToolRegistry` |
| `McpPolicyRules` | `src/lib/mcp/policy/mcp-policy-rules.ts` | Server allowlist + tool approval rules |
| `McpCapabilityResolver` | `src/lib/mcp/resolver/mcp-capability-resolver.ts` | Resolves skill MCP requirements |
| `McpAuditService` | `src/lib/mcp/audit/mcp-audit-service.ts` | Arg sanitization + result summarization |
| `McpListToolsHandler` | `src/lib/tools/handlers/runtime/mcp-list-tools.ts` | Agent discovery tool (`mcp_list_tools`) |

`McpRegistry` rejects duplicate MCP servers by normalized URL, so the same endpoint cannot be added twice through Settings or agent-driven server registration. Normalization trims whitespace, ignores URL fragments, and treats equivalent variants such as host casing or a trailing slash as the same endpoint.

### Tool Naming Convention

MCP tools are registered with the name pattern `mcp_<serverName>_<toolName>`, e.g., `mcp_github_list_prs`. Names are sanitized to match `^[a-z][a-z0-9_]*$`.

### Connection Flow

1. User adds MCP server via Settings > MCP Servers tab (with optional custom headers and Vault credential binding for authenticated servers)
2. On connect: SDK Client connects via transport (merging static headers + vault-resolved Bearer tokens), discovers tools/resources/prompts
3. Capabilities are cached in `mcpCapabilityCache` table
4. At each agent run, MCP tools are registered into the per-run `ToolRegistry`
5. Agent can call `mcp_list_tools` to discover available tools
6. Tool calls flow through the standard policy engine + event bus

### Agent-Driven Server Addition

The agent can propose adding new MCP servers via the `mcp_request_add_server` tool. This follows the approval system:

1. Agent calls `mcp_request_add_server` with `name`, `url`, `transportType`, `reason`, and optional `headers`
2. The runtime engine evaluates the `mcp.request_add_server` domain policy before execution
3. If `agentRequestedServerAlwaysRequiresApproval` is enabled, a formal `ApprovalRequest` is created and the run pauses
4. An inline `McpServerProposalCard` renders in the chat with server details + Approve/Deny buttons
5. The approval also appears in the Approvals screen for review
6. On approval: the run resumes, the tool registers the server via `McpRegistry`, connects via `McpConnectionManager`, and the MCP store refreshes
7. On denial: the run completes with a denial message

**Files:** `src/lib/tools/handlers/runtime/mcp-request-add-server.ts`, `src/components/chat/mcp-server-proposal-card.tsx`

### Policy Integration

- `mcpServerAllowlist` in `PolicySet`: restricts which MCP servers the agent can use
- `mcpToolApprovalRequirements` in `PolicySet`: requires user approval for specific tool patterns
- `agentRequestedServerAlwaysRequiresApproval` in `mcpClientPolicy`: requires user approval for agent-proposed servers (evaluated via domain policy routing in the runtime engine)

### Events

5 MCP-specific event types: `mcp.server.connected`, `mcp.server.disconnected`, `mcp.server.error`, `mcp.tool.called`, `mcp.capabilities.discovered`

### Vault Integration

MCP server authentication uses a two-layer header system:
1. **Static custom headers** — arbitrary key-value pairs configured per server via the Settings UI Authentication section (e.g., `X-Api-Key`, `Accept`). These are stored in `McpServerConfig.headers`.
2. **Vault credential bindings** — secrets stored encrypted in the Vault, linked to servers via `CredentialBinding` with `targetType: 'mcp_server'`. At connection time, bound secrets are decrypted and injected as `Authorization: Bearer <token>` headers.

Both layers are merged by `McpConnectionManager.resolveHeaders()` before transport creation. The Settings UI exposes both: a key-value header editor and a Vault secret binding dropdown.

**Security policy**: The agent's core system prompt and the `mcp_request_add_server` tool description both enforce a strict rule: the agent must NEVER ask users to paste tokens, passwords, or secrets in the chat. Instead, it must guide users to store credentials in the Vault and bind them to servers via the Settings UI Authentication section.

### Skill Manifest Extensions

Skills can declare MCP requirements:
- `requiredMcpServers`: servers that must be connected
- `requiredMcpTools`: specific tools that must be available

Skills can declare platform and bridge requirements:
- `supportedPlatforms`: array of `BridgePlatform` (`"macos"`, `"windows"`, `"linux"`). Empty or absent means all platforms.
- `bridgeRequirement`: `"never"` (default), `"optional"`, or `"required"`. Controls whether the OS Loop Bridge must be connected.

Platform is resolved using bridge system info when available, with browser user-agent fallback. Incompatible skills are blocked from installation. Bridge-required skills are blocked from execution when the bridge is not connected.

Skills declaring `compatibilityRequirements` with bridge capability names (e.g., `system_tools`, `filesystem`, `mcp_proxy`) are validated against the bridge's reported capabilities. If the bridge is not connected or lacks a required capability, the skill is marked incompatible.

#### Tray Prompt Flow

When the bridge has tray mode enabled (default), command execution and tool installation requests that don't match a whitelist rule are shown as approval prompts in the system tray. The user can approve (once or with whitelisting) or reject. Tool installations always prompt — they are never auto-whitelisted.

---

## MCP (Model Context Protocol) Server

OS Loop AI also exposes itself as a local MCP server, allowing external MCP clients (browser extensions, other tabs, embedded agents) to access OS Loop AI's capabilities through a controlled interface.

### Architecture

```
External MCP Client (browser ext / other tab)
        │
        ▼  (BroadcastChannel / MessageChannel)
  LocalMcpServer
        │
        ├── CapabilityFirewall (allowlist + rules)
        │
        ├── Tools
        │     ├── osloop.search_memory  → MemorySearchService
        │     ├── osloop.run_skill      → SkillExecutionService
        │     └── osloop.get_run_status → RunRuntimeManager
        │
        ├── Resources
        │     ├── memory://recent       → Recent memories
        │     ├── skills://installed    → Installed skill summaries
        │     └── runs://active         → Active run projections
        │
        └── Event Bus (audit: mcp-server.* events)
```

### Key Components

| Component | File | Purpose |
|-----------|------|---------|
| `LocalMcpServer` | `src/lib/mcp-server/core/local-mcp-server.ts` | JSON-RPC 2.0 request router with lifecycle |
| `McpServerTransport` | `src/lib/mcp-server/core/mcp-server-transport.ts` | MessageChannel + BroadcastChannel transports |
| `CapabilityFirewall` | `src/lib/mcp-server/firewall/capability-firewall.ts` | Allowlist + rule-based access control |
| `SearchMemoryTool` | `src/lib/mcp-server/tools/search-memory-tool.ts` | Exposes memory search to external clients |
| `RunSkillTool` | `src/lib/mcp-server/tools/run-skill-tool.ts` | Exposes skill execution to external clients |
| `GetRunStatusTool` | `src/lib/mcp-server/tools/get-run-status-tool.ts` | Exposes run status to external clients |

### Capability Firewall

The firewall enforces strict access control:

- **Allowlist-based**: only explicitly allowed tools and resources are accessible
- **External MCP block**: tools prefixed with `mcp_` are always blocked to prevent MCP client → OS Loop server → MCP external chaining
- **Sensitive URI block**: `vault://`, `credentials://`, `filesystem://` resources are always blocked
- **Custom rules**: extend via `FirewallRule` interface (mirrors `PolicyRule` pattern)
- **Default deny**: any tool/resource not explicitly allowed is blocked

### Data Sanitization

All outputs are sanitized before returning to external clients:
- Embedding vectors (`Float32Array`) stripped from memory results
- Internal state (`eventBuffer`, `abortController`) stripped from run handles
- Tool arguments sanitized via existing `sanitizeToolArgs`
- Results summarized via existing `summarizeToolResult`

### Events

6 MCP server event types: `mcp-server.started`, `mcp-server.stopped`, `mcp-server.tool.called`, `mcp-server.tool.denied`, `mcp-server.resource.read`, `mcp-server.resource.denied`

---

## OS Loop Bridge (Optional Native Companion)

The OS Loop Bridge is an optional native desktop application that extends the browser-based web app with OS-level capabilities: MCP stdio/custom server proxy, native filesystem access, sleep prevention (awake), system information, system tool discovery/installation, and command execution. The bridge is entirely optional — the web app functions fully without it.

### Architecture

```
Web App (browser)
       │
       ├── Bridge Discovery (checks configured port 47832 by default)
       │         │
       │         ▼
       ├── Session Manager (handshake + token refresh)
       │         │
       │         ▼
       ├── HTTP Client (typed methods for all bridge API routes)
       │         │
       │         ▼
       ├── WebSocket Event Source (ws://127.0.0.1:{port}/ws/v1/events)
       │         │
       │         ▼
       └── Event Relay → RuntimeEventBus (maps bridge events to existing runtime events)
```

### Protocol

- **Version**: `osloop.bridge.v1`
- **Discovery**: Single health probe at `http://127.0.0.1:{configuredPort}/api/v1/health` using the persisted configured port (`47832` by default). There is no port scanning.
- **Custom protocol**: `osloop://` for open/focus/ensure-server/settings (not main transport)
- **Auth**: Session token via `X-OSLOOP-BRIDGE-TOKEN` header
- **WebSocket**: 33 event types for MCP, awake, filesystem, system tools, system commands, bridge jobs, and session lifecycle
- **Origins**: `localhost`/`127.0.0.1` in dev; `https://osloop.ai` and `https://www.osloop.ai` in prod

### Modules

| Module | Path | Description |
|---|---|---|
| Contracts | `src/lib/bridge/contracts/` | Canonical TypeScript types matching the exact bridge protocol |
| Config | `src/lib/bridge/config/` | Persisted bridge port validation plus exact health/handshake/refresh URL builders |
| Discovery | `src/lib/bridge/discovery/` | Single-port health probe for the configured bridge port (returns `protocolMatch` flag) |
| Session | `src/lib/bridge/session/` | Handshake, token management, auto-refresh at 80% TTL |
| HTTP Client | `src/lib/bridge/client/` | Typed methods for all bridge API routes |
| Event Source | `src/lib/bridge/events/` | WebSocket event handling + relay to RuntimeEventBus |
| Protocol Launch | `src/lib/bridge/protocol/` | Custom protocol launch (`osloop://open`, `focus`, `settings`, `ensure-server`) |
| Runtime | `src/lib/bridge/runtime/` | Orchestrator + MCP adapter for bridge-proxied servers |
| Store | `src/stores/bridge-store.ts` | Zustand store with persisted bridge management state, runtime activation status, reconnect loop, and protocol launch actions |

The root app provider (`src/components/layout/providers.tsx`) creates a single `bridgeStore` and publishes it through `BridgeStoreContext`, so Settings bridge panels and other bridge-aware UI consume the same discovery/session/capability state.

The bridge HTTP client accepts either a bare bridge origin (`http://127.0.0.1:47832`) or the handshake-returned `session.httpBaseUrl` (`http://127.0.0.1:47832/api/v1`) and normalizes route joining so `/api/v1` is never duplicated.

### Bridge Status Model

The bridge runtime now tracks two complementary layers of state:

1. `bridgeStatus: BridgeStatus` for transport/protocol health.
2. `activationState: BridgeActivationState` for user-facing bridge management lifecycle.

`bridgeStatus` retains the semantic protocol states below:

| Status | Meaning |
|---|---|
| `unknown` | Initial state, no discovery attempted |
| `not_installed` | Discovery completed, no bridge found on the configured port |
| `not_running` | Reserved for installed-but-unavailable bridge semantics |
| `available` | Bridge healthy, session active |
| `outdated` | Bridge found but protocol version mismatches |
| `handshake_failed` | Bridge found but handshake returned error |
| `session_expired` | Session token expired |

`activationState` exposes the management/runtime semantics used by the Settings UI and reconnect logic:

| Activation State | Meaning |
|---|---|
| `not_configured` | User has never explicitly connected/configured the bridge from the web UI |
| `connecting` | Explicit user-driven connect/activate flow is in progress |
| `connected` | Bridge session is active and managed |
| `reconnecting` | Managed bridge is being woken with `osloop://ensure-server` and retried on the persisted port |
| `disconnected` | Bridge was previously configured and auto-reconnect remains enabled, but the session is currently detached |
| `manually_disconnected` | Web app detached from the bridge and stopped auto-reconnect without shutting down the local bridge process |

### Bridge Management State & Reconnect

The bridge store persists a bridge management record with:

- `configuredPort`
- `bridgeConfiguredByUser`
- `autoReconnectEnabled`

Behavior:

- Explicit **Connect Bridge** actions persist the configured port, set `bridgeConfiguredByUser = true`, and enable `autoReconnectEnabled = true`.
- If the bridge was never configured by the user, the web app does **not** start the reconnect loop.
- If the bridge was configured and auto reconnect is enabled, runtime disconnects trigger a periodic reconnect loop.
- The reconnect loop uses `osloop://ensure-server`, waits briefly for the native bridge to wake, then retries bridge health + handshake on the persisted configured port.
- **Disconnect Bridge** is a web-side detach only: it marks the runtime disconnected, preserves the configured port, and disables further reconnect attempts without killing the local bridge app. Manual disconnect stops auto reconnect immediately.

A `loading: boolean` flag indicates when scan/connect is in progress. The pure `deriveBridgeStatus()` function still maps discovery result + session state + error code to the protocol status layer.

### API Routes

Unauthenticated: health, handshake, refresh. Authenticated: bridge info, capabilities, MCP CRUD + call, awake status/acquire/release, filesystem targets/select/read/write, system info, system tools list/locate/install, system commands execute/runs/terminate.

### Bridge Capability Routing

The runtime can route capabilities through either the browser-native implementation or the bridge desktop companion, based on per-domain preferences stored in `AgentSettings.bridgeCapabilityPreferences`.

| Domain | Browser Fallback | Bridge Backend | Preference Key |
|---|---|---|---|
| MCP | SSE / Streamable HTTP | Bridge MCP proxy (stdio/custom support) | `mcp` |
| Awake | `navigator.wakeLock` | Bridge native sleep prevention | `awake` |
| Filesystem | File System Access API | Bridge native filesystem | `filesystem` |
| System Info | `navigator.platform` / `userAgent` (limited) | Full OS info via bridge | `system_info` capability |
| System Tools | Unavailable | Tool discovery, install, command exec | `system_tools` capability |
| Install Recipes | Unavailable | Curated install recipes for known tools | `tool_install_recipes` capability |

**Preference values:** `'auto'` (default — browser first, bridge fallback), `'prefer_bridge'`, `'prefer_browser'`.

**MCP auto mode:** servers with `browserCompatibility: 'incompatible'` are automatically routed through bridge proxy. CORS failures on browser_direct trigger automatic fallback to bridge_proxy.

**Scheduling** is fully owned by the web runtime (browser reconciler + IndexedDB). The bridge does not participate in scheduling.

**Routers:** `src/lib/capabilities/wake-lock/wake-lock-router.ts`, `src/lib/capabilities/filesystem/filesystem-router.ts`, `src/lib/mcp/routing/mcp-transport-router.ts`.

**Bridge tool handlers:** `bridge_get_status`, `bridge_get_capabilities`, `bridge_open_app`, `bridge_get_download_link`, `bridge_get_recommendation_for_task`, `system_get_os_info`, `system_list_tools`, `system_locate_tools`, `system_install_tool`, `system_execute_command`, `system_list_command_runs`, `system_get_command_run`, `system_terminate_command_run`, `system_list_install_recipes`, `system_resolve_install_recipe` (in `src/lib/tools/handlers/runtime/`).

**Tool install recipes:** The bridge provides a curated catalog of install recipes for known developer tools via `GET /api/v1/system/tools/recipes` and `POST /api/v1/system/tools/recipes/resolve`. Recipes are platform- and architecture-aware and specify package manager commands, version strategies, and verification commands. The resolve endpoint returns a concrete install command for the current environment or a structured failure reason (`tool_not_found`, `platform_not_supported`, `architecture_not_supported`, `no_compatible_install_method`). The `tool_install_recipes` bridge capability must be present for recipe actions. Install strategy modes: `recipe_required` (only curated recipes allowed), `prefer_recipe_fallback_custom` (try recipe first, fall back to custom proposal), `custom_only` (direct install proposal). Default behavior: prefer recipe resolution for known tools; custom proposals remain possible for unknown tools but are approval-gated.

### Bridge Agent Awareness

The agent runtime is fully bridge-aware. The capability snapshot includes bridge state (status, version, capabilities, port, session validity, connection status) plus derived fields: `toolInstallationPossible`, `commandExecutionPossible`, and `osInfoSource` ('bridge' | 'browser_fallback'). The core agent prompt includes a dedicated `## OS Loop Bridge` section that:
- Explains what the bridge is and when it's useful (MCP proxy, awake, filesystem, system tool discovery, tool installation, command execution)
- Instructs the agent to use bridge tools to check status, get recommendations, offer downloads, and launch the app
- Provides behavioral rules by recommendation level (required/recommended/optional)
- Shows current bridge connection status dynamically
- Includes a `### System Capabilities` subsection describing tool discovery, installation, command execution, and OS info resolution
- Instructs the agent that tool installation and command execution always require user authorization
- Instructs the agent that periodic tasks using system tools require approval at creation/modification time
- Includes bridge rejection recovery guidance: when the bridge rejects an operation, the agent explains the rejection, offers alternatives, and continues helping
- Includes timeout guidance: default 300s, adjustable via timeoutMs for long-running operations
- When bridge is absent, explains what capabilities require the bridge and directs to `bridge_get_download_link`
- Instructs the agent to reason about the OS (via `system_get_os_info`) before proposing install methods or tool variants

**Capability snapshot:** `src/lib/runtime/runtime-capability-snapshot.ts` — includes `toolInstallationPossible` (bridge + system_tools), `commandExecutionPossible` (bridge + system_tools), `osInfoSource` ('bridge' when system_info available, 'browser_fallback' otherwise). The formatted prompt includes Tool Installation/Command Execution availability with authorization note and OS Info Source.

**Recommendation model:** `src/lib/bridge/recommendation/bridge-recommendation.ts` — pure function `computeBridgeRecommendation()` returns `optional`, `recommended`, or `required` based on task context (MCP incompatibility, long-running tasks, filesystem needs, tool installation, command execution, local tool discovery, OS detection) and current bridge state. Tool install/execute/discovery without bridge → required. OS detection without bridge → recommended (browser fallback exists).

**Explanation copy:** `src/lib/bridge/bridge-explanation.ts` — reusable user-facing text shared between agent prompt and UI. Includes `systemToolCapabilities` and `authorizationNote` keys.

### Contract Document

See [`docs/osloop-bridge-contract.md`](./docs/osloop-bridge-contract.md) for the full bridge protocol specification.

---

## Voice Interaction System

Voice interactions run through the same normalized event-driven runtime as text chat. Voice is an input/output modality layer — transcribed speech feeds into the chat runtime runner as a normal user message, and TTS synthesizes the response. The runtime engine is unmodified; voice state is tracked separately and synchronized via the event bus.

### Voice Architecture

```
Browser Microphone
       │
       ▼
  VoiceFlowOrchestrator
       │
       ├─── VoiceSessionService (state machine + persistence)
       │         │
       │         ├── VoiceSession entity (IndexedDB via Dexie)
       │         └── voice.state.changed events (RuntimeEventBus)
       │
       ├─── Provider capabilities (VoiceInputCapability / VoiceOutputCapability)
       │         │
       │         ├── transcribe(audio) → text  (speech-to-text)
       │         └── synthesize(text) → audio  (text-to-speech)
       │
       ├─── ChatRuntimeRunner.run()  ← same path as typed messages
       │         │
       │         └── executeRun() → runtime events
       │
       └─── VoiceRuntimeBridge
                 │
                 └── subscribes to runtime events → maps to voice states
```

### Voice Session States (8)

| State | Description |
|---|---|
| `idle` | No active voice interaction |
| `listening` | Microphone active, capturing audio |
| `transcribing` | Audio captured, running speech-to-text |
| `thinking` | Transcription sent to runtime, LLM processing |
| `tool_activity` | Runtime is executing a tool or skill |
| `speaking` | TTS synthesizing or playing assistant response |
| `interrupted` | User interrupted during listening/thinking/speaking |
| `failed` | Error occurred (microphone denied, transcription failed, etc.) |

### State Transitions

```
idle ──────────► listening ──────► transcribing ──────► thinking
  ▲                 │                   │                  │
  │                 ▼                   ▼                  ▼
  │            interrupted          idle/failed      tool_activity
  │                 │                                     │
  │                 ▼                                     ▼
  │          idle / listening                        thinking / speaking
  │                                                       │
  │◄───────────── speaking ◄──────────────────────────────┘
  │                 │
  │                 ▼
  │            interrupted / idle
  │                 │
  └─────────────────┘
```

All transitions are validated by a pure state machine (`src/lib/voice/voice-state-machine.ts`). Invalid transitions throw.

### Capability Usage

Voice capabilities are modeled as optional properties on `LlmProviderCapabilities`:

- **`voiceInput?: VoiceInputCapability`** — speech-to-text. The orchestrator calls `transcribe(audio)` to convert captured audio to text.
- **`voiceOutput?: VoiceOutputCapability`** — text-to-speech. The orchestrator calls `synthesize(text, voice)` after the runtime completes.
- **`realtimeConversation?: RealtimeConversationCapability`** — direct streaming voice (future). Bypasses the standard transcribe→run→synthesize flow.

Vendor logic stays inside provider adapters. The voice service, store, and bridge never reference vendor-specific types.

### Voice UI Behavior

The voice store (`src/stores/voice-store.ts`) tracks:
- `activeVoiceSessionId` — current voice session
- `voiceState` — one of the 8 states above
- `transcriptionText` — latest transcription result
- `error` — error message when in `failed` state

State is updated via `voice.state.changed` events from the event bus (single source of truth). The voice store subscribes to these events and filters by `voiceSessionId` to ignore unrelated sessions.

The voice store and chat store operate independently — voice state transitions do not interfere with chat `runStatus`, `messages`, or `pendingAssistantText`.

### Key Implementation Files

| File | Purpose |
|---|---|
| `src/types/voice.ts` | `VoiceSession`, `VoiceSessionState`, `VoiceTranscriptChunk`, `VoiceOutputChunk` |
| `src/types/events.ts` | `VoiceStateChangedPayload` with `voiceSessionId` |
| `src/lib/voice/voice-state-machine.ts` | Pure state transition map + validation |
| `src/lib/voice/voice-session-service.ts` | Session creation, state transitions, persistence, event emission |
| `src/lib/voice/voice-runtime-bridge.ts` | Maps runtime events to voice state transitions |
| `src/lib/voice/voice-flow-orchestrator.ts` | Full voice flow: transcribe → run → synthesize |
| `src/lib/db/repositories/voice.repository.ts` | `DexieVoiceSessionRepository` |
| `src/stores/voice-store.ts` | Zustand store for voice UI state |
| `src/stores/voice-store-context.ts` | React context for voice store |

---

## Browser-Local Scheduler System

The scheduler runs entirely in the browser with no server-side cron. Tasks are persisted locally in IndexedDB.

### Scheduler Architecture

The scheduler is organized into three layers:

- **`src/lib/scheduler/core/`** — Pure domain functions: `computeNextRunAt`, `computeMissedRuns`, `computeRetryDelay`, `shouldRetry`, `createScheduledTask`
- **`src/lib/scheduler/engine/`** — Reconciler engine, runtime runner, session management
- **`src/stores/scheduler-store.ts`** — Zustand store for task CRUD and reconciler lifecycle

### Scheduler Behavior

- **Reconciliation loop**: A `setInterval`-based tick (every 15 seconds) queries due tasks from the `scheduledTasks` table and creates `ScheduledRun` records. When the tab is backgrounded, `setInterval` is throttled by the browser; an immediate reconciliation fires on `visibilitychange` back to visible.
- **Schedule types**: `interval` (fixed ms period), `cron` (5-field expression via `cron-parser`), `once` (one-time execution at a specific datetime).
- **Missed-run policies**: When a task's `nextRunAt` is in the past (e.g., tab was closed):
  - `skip` — advance `nextRunAt` to the next future occurrence, create no runs
  - `replay` — create exactly one run, then advance `nextRunAt`
  - `catch_up` — create one run per missed period (capped at 50), then advance `nextRunAt`
- **Retry policy**: Failed runs can be retried with `fixed` or `exponential` backoff, configurable `maxRetries`, `baseDelayMs`, and `maxDelayMs`.
- **Runtime integration**: Scheduled runs invoke the same `executeRun` engine as chat-triggered runs, using `trigger: 'scheduler'`. Each task gets a dedicated conversation session prefixed with `[Scheduler]`.
- **Once-type tasks**: Automatically disabled (`enabled: false`) after execution.
- **Concurrency guard**: Tasks with an existing `running` run are not double-scheduled. The reconciliation loop uses a boolean guard to prevent overlapping ticks.
- **Execution modes**: `local` (runs in browser via agent runtime) and `local_extension` (reserved for future browser extension integration).

### Scheduler Events

The reconciler emits events through the `RuntimeEventBus`:

- **`scheduler.task_triggered`** — emitted each time a task run is executed (includes `triggerType: 'scheduled' | 'retry'`)
- **`scheduler.task_catchup_executed`** — emitted when multiple missed runs are executed under the `catch_up` policy (includes `missedRunCount`, `runIds`, `oldestMissedAt`)

### Agent Integration

The agent can programmatically manage scheduled tasks via the `scheduler_manage` tool:

- **Actions**: `create`, `update`, `delete`, `list`, `get`
- **Available in**: Both `ChatRuntimeRunner` and `SchedulerRuntimeRunner`
- This allows the agent to autonomously schedule future work, modify schedules, or clean up completed one-time tasks.

### Scheduler UI

- **Task list**: Displays all scheduled tasks with name, schedule summary, next run time, missed-run policy badge, and retry policy indicator.
- **Paused tasks**: Visually distinct with muted opacity and a "Paused" badge.
- **Create/edit form**: Name, description, schedule type selector (with conditional fields), missed-run policy selector, and optional retry policy with full configuration.
- **Task detail panel**: Shows selected task with pause/resume, edit, and delete actions.
- **Run history**: Lists recent runs for a selected task with status badges (pending/running/completed/failed), timestamps, error messages, and retry counts.
- **Route**: `/scheduler`

### Browser-Local Scheduling Limitations

- `setInterval` is throttled to ~1 tick/minute in background tabs (Chromium). The visibility-change handler compensates.
- No guaranteed sub-second precision; the reconciliation interval is 15 seconds.
- Scheduling depends on the tab being open. If the browser is closed, no tasks run until reopened.
- Missed-run policies handle the gap between intended and actual execution times.

### Scheduler Key Files

| File | Purpose |
|---|---|
| `src/types/scheduler.ts` | Type definitions: `ScheduledTask`, `ScheduledRun`, `RetryPolicy`, `MissedRunPolicy`, `ScheduledTaskExecutionMode` |
| `src/lib/scheduler/core/scheduler-service.ts` | Pure functions: `computeNextRunAt`, `computeMissedRuns`, `computeRetryDelay`, `shouldRetry`, `createScheduledTask` |
| `src/lib/scheduler/engine/scheduler-reconciler.ts` | Reconciliation engine with event emission: `reconcile`, `startReconciliationLoop` |
| `src/lib/scheduler/engine/scheduler-runtime-runner.ts` | Creates runtime runs from scheduled tasks via `executeRun` |
| `src/lib/scheduler/engine/scheduler-session-service.ts` | Manages dedicated conversation sessions for scheduled tasks |
| `src/lib/tools/handlers/runtime/scheduler-manage.ts` | Agent tool handler for scheduler CRUD (`scheduler_manage`) |
| `src/stores/scheduler-store.ts` | Zustand store: task CRUD, toggle enabled, run loading, reconciler lifecycle |
| `src/stores/scheduler-store-context.ts` | React context for scheduler store |
| `src/components/scheduler/scheduler-view.tsx` | Top-level scheduler page component |
| `src/components/scheduler/scheduled-task-list.tsx` | Task list component |
| `src/components/scheduler/scheduled-task-card.tsx` | Individual task card with policy badges |
| `src/components/scheduler/scheduled-task-form.tsx` | Create/edit form for scheduled tasks |
| `src/components/scheduler/scheduled-run-list.tsx` | Run history list for selected task |
| `src/components/scheduler/scheduled-run-row.tsx` | Individual run row with status badge |

---

## Observability, Run History & Replay

### Observability Model

All runtime activity is captured as structured events (90 event types) emitted through the `RuntimeEventBus`. Events are persisted to IndexedDB (`runtimeEventLogs` table) asynchronously alongside `agentRuns` and `agentRunSteps` tables. This provides full execution traceability without any remote dependency.

Event categories:
- **Run lifecycle**: `run.created`, `run.status`, `run.completed`, `run.failed`, `run.paused`, `run.resumed`
- **Thinking**: `thinking.started`, `thinking.updated` (safe summaries only), `thinking.completed`
- **Tool/Skill execution**: started, progress, completed, failed events for both tools and skills
- **Marketplace**: search started/completed, install started/completed, generate started/completed
- **Approvals**: created, requested, resolved
- **Assistant messaging**: started, delta (streaming chunks), completed
- **Memory/Conversation**: `memory.persisted`, `conversation.compacted`
- **Documents/Voice**: `document.changed`, `document.rolledback`, `voice.state.changed`

### Run History

Run history is automatically persisted for every agent execution. The observability service layer (`src/lib/observability/observability-service.ts`) provides query APIs:

- `getRunHistory(deps, sessionId?)` — all runs sorted by start time, with step/event counts
- `getRunDetail(deps, runId)` — single run with steps sorted by step number
- `getStepDetail(deps, runId, stepNumber)` — step decision, result, and related events within the step time window
- `getRunEvents(deps, runId)` — all events for a run sorted by timestamp

The `/history` page shows a two-column layout: run list on the left, detail/replay on the right.

### Replay Behavior

Replay is **read-only inspection/reconstruction**, not re-execution. The replay builder (`src/lib/observability/replay-builder.ts`) constructs a `ReplayTimeline` on-demand from persisted `RuntimeEventLogRecord` entries — no separate replay storage is needed.

The replay viewer reconstructs the following activity states from event data:
- Thinking summaries (safe, no raw chain-of-thought)
- Tool activity (tool name, args, result, duration)
- Skill activity (skill name, progress, result)
- Marketplace activity (search queries, install results)
- Approval states (requested, resolved decisions)
- Assistant message progression (where stored via delta events)
- Completion/failure status

Replay controls: step backward, play/pause (timer-based auto-play), step forward, seek slider, speed selector (1x/2x/4x). The UI clearly shows a "Viewing History" banner to distinguish replay from live run activity.

### Debugging Usage

1. Navigate to `/history` in the sidebar
2. Select a run from the history list to see its details (status, trigger, duration, decisions, steps)
3. Click any step to inspect its decision, result, and related events
4. Click "Replay" to step through the full event timeline of a completed or failed run
5. Use auto-play or step-by-step to trace exactly what the agent did

Key files:
- `src/lib/observability/observability-service.ts` — query/aggregation service
- `src/lib/observability/replay-builder.ts` — replay timeline builder
- `src/stores/observability-store.ts` — Zustand store (run history, selection, replay state)
- `src/components/observability/` — UI components (history view, run detail, step detail, timeline, replay viewer)

---

## Optional Sync System

### Sync Modes

| Mode | Description |
|------|-------------|
| **Local-only** (default) | All data stays in browser IndexedDB. No network requests, no account required. Full product functionality. |
| **Account-linked sync** | Enabled when user creates an account and explicitly toggles sync on. Data syncs between devices via Next.js API routes backed by Supabase. |

### Account-Linked Sync Behavior

1. User signs in via NextAuth.js (Google or GitHub OAuth)
2. User enables sync in Settings > Sync Preferences
3. A device record is registered locally and remotely
4. Sync cycle runs: **pull** remote changes → **merge** using last-write-wins → **push** local changes
5. Sync triggers: manual, on app launch, or periodic (default every 5 minutes)
6. Tombstone-based soft deletes propagate across devices

### Sync Entity Types

| Entity | Synced? | Notes |
|--------|---------|-------|
| Conversations | Yes | Session metadata and messages |
| Memories | Yes | Excludes `sensitivity: 'restricted'` entries |
| Agent documents | Yes | All 8 document types |
| Skill metadata | Yes | Manifests and config; marketplace code re-fetched |
| Settings | Yes | AgentSettings document |
| Vault secrets | **Never** | Device-local only |
| Vault bindings | **Never** | Device-local only |

### Next.js API Route Role

All remote interactions go through Next.js API routes (`src/app/api/`). The browser client never connects directly to Supabase.

| Route | Responsibility |
|-------|---------------|
| `api/auth/[...nextauth]` | OAuth authentication (Google, GitHub) via NextAuth.js |
| `api/sync` | Bidirectional sync: pull and push operations |
| `api/sync/snapshot` | Store/retrieve state snapshots for recovery |
| `api/account` | User profile and account deletion |
| `api/account/devices` | Device registration, heartbeat, and removal |

### Supabase Role

Supabase provides server-side infrastructure for optional remote features:
- **PostgreSQL** — storage for synced data, devices, snapshots
- **Authentication** — OAuth integration (delegated through NextAuth.js)
- **Storage** — asset storage for marketplace packages (future)

Supabase is never initialized in local-only mode. No Supabase environment variables are required in the browser bundle.

### Secret Sync Policy

| Policy | Behavior |
|--------|----------|
| `never` (default) | Vault secrets and bindings are never included in sync. This is the safest mode. |
| `encrypted_only` | The encrypted `ArrayBuffer` blob syncs between devices. The vault encryption model is preserved — devices without the passphrase cannot decrypt. |

**Security guarantees:**
- Plaintext secret sync is **never** allowed regardless of policy
- The `SyncEntityType` union excludes vault tables at the type level
- `validateSyncPayload()` runtime-strips any vault entity types before push
- `assertNoPlaintextSecrets()` scans payloads as a final safety net
- Devices unable to decrypt encrypted secrets fail safely with a clear error
- Local-only bindings and secrets remain local even when normal sync is enabled

### Key Files

| File | Purpose |
|------|---------|
| `src/types/sync.ts` | All sync types (SyncOperation, DeviceRecord, StateSnapshot, SyncChangeRecord, etc.) |
| `src/lib/sync/sync-engine.ts` | Orchestrator: pull→merge→push cycle, enable/disable sync |
| `src/lib/sync/sync-adapter.ts` | SyncRemoteAdapter interface, HttpSyncRemoteAdapter, NullSyncRemoteAdapter |
| `src/lib/sync/change-tracking-service.ts` | Record and query local entity changes |
| `src/lib/sync/entity-merge-policy-service.ts` | Per-entity merge strategies and conflict resolution |
| `src/lib/sync/secret-sync-policy-service.ts` | Vault sync guards (3-layer protection) |
| `src/lib/sync/sync-queue-service.ts` | Sync operation lifecycle (pending→running→completed/failed) |
| `src/lib/sync/device-registration-service.ts` | Device registration and heartbeat |
| `src/lib/sync/state-snapshot-service.ts` | Local state snapshots and comparison |
| `src/app/api/sync/route.ts` | Sync push/pull API endpoint |
| `src/app/api/account/devices/route.ts` | Device coordination endpoint |
| `src/app/api/_lib/supabase-client.ts` | Server-only Supabase client initialization |
| `src/app/api/_lib/auth-guard.ts` | Session validation for API routes |

---

## Project Status

Phase 1 complete: application skeleton, shell layout, tooling, and test foundation.
Phase 2 complete: shared type contracts (15 groups, 120+ types, 106 contract tests).
Phase 3 complete: local persistence (Dexie + IndexedDB, 20 tables, schema v1, repository pattern, blob-safe storage, 95 tests).
Phase 4 complete: agent bootstrap and persistent document management (bootstrap seeding, boot lifecycle, document CRUD with versioning, reset flow, state bundle loader, 45 tests).
Phase 5 complete: conversation system (session lifecycle, streaming messages, title generation, compaction — schema v2, 51 tests).
Phase 6 complete: browser-local memory system (embedding generation, vector search worker, memory candidate extraction, planner retrieval — schema v3, 49 tests).
Phase 7 complete: browser-local vault system (PBKDF2+AES-GCM encryption, vault unlock lifecycle, binding validation, secret/binding CRUD, binding resolution — 77 tests).
Phase 8 complete: LLM provider architecture (OpenAI, Gemini, Claude adapters, ProviderRegistry, normalized error/request/response models, SSE streaming, capability discovery, voice + realtime for OpenAI — 82 tests).
Phase 9 complete: browser runtime core (planner context builder, agent runtime engine, policy engine, runtime event bus, thinking summary emitter, auditable run/step persistence — 52 tests).
Phase 10 complete: browser-local tool system (ToolManifest validation, ToolRegistry, ToolExecutor, JSON Schema validation, network policy enforcement, lifecycle events, 3 built-in tools — 90 tests).
Phase 11 complete: local skill authoring and execution system (draft/edit/version/validate/activate/disable/export/import/execute, SkillRegistry, safe expression evaluator, authorship tracking — schema v4, 116 tests).
Phase 12 complete: marketplace model and runtime integration (search/install/update/disable/fork/publish, reuse-before-generate policy, trust and compatibility evaluation, remote adapter boundary, decision handler integration — schema v5, 36 tests).
Phase 13 complete: skills and marketplace frontend UI (skill builder with draft editor/manifest/steps/config schema, validation panel, execution panel, import/export, installed skills list, marketplace browser, Zustand skill store with DI, noop marketplace adapter — 210 tests across 22 test files).
Phase 14 complete: skills and marketplace product surfaces hardening (single-page detail modes for draft/package/marketplace, structured validation issue targeting, marketplace detail/install panel, fork-to-local from package detail, setup/configuration flow with configured transition, lifecycle visibility tightening — 221 skills tests across 23 test files).
Phase 17 complete: voice interaction system (voice session entity/repository, 8-state machine with exhaustive validation, voice session service, voice-runtime bridge, voice flow orchestrator with STT/TTS capability usage, Zustand voice store, continuous mode — schema v6, 110 tests across 7 test files).
Phase 19 complete: browser-local scheduler system (scheduled task CRUD, reconciliation engine, missed-run policies catch_up/replay/skip, retry with fixed/exponential backoff, runtime integration via executeRun, scheduler UI with task list/form/run history/policy badges — schema v7, 59 tests across 6 test files).
Phase 20 complete: observability, run history, execution viewer & replay system (observability service, replay builder, observability store, run history list, run detail view, step detail view, activity timeline, replay viewer with controls, history page — 38 tests across 6 test files).
Phase 21 complete: optional sync system (SyncRemoteAdapter interface, change tracking, entity merge policies with last-write-wins + tombstones, secret sync policies with 3-layer protection, sync queue with state machine, device registration, state snapshots, sync engine orchestrator, HttpSyncRemoteAdapter + NullSyncRemoteAdapter, NextAuth.js OAuth, Next.js API routes for sync/account/devices, Supabase server-side integration, expanded SyncPreferences with validation — schema v8, 76 tests across 11 test files).
Phase 22 complete: runtime marketplace integration refactor — repository-backed reuse-before-generate (wired real GitHub adapter into ChatRuntimeRunner and SchedulerRuntimeRunner, enriched marketplace events with repository provenance and sourcesSummary, added fallbackAfterSearch indicator to generate events, 6 integration tests — 1598 tests across 162 test files).
Phase 23 complete: marketplace UI refactor for repository-based architecture — repository source management UI (add/remove/enable/disable custom sources, official source always present), collapsible sources panel in marketplace browser, repository provenance on skill cards ("from {sourceLabel}"), TrustBadge and source metadata in marketplace detail view, Fork to Local button, source info and trust badge in install confirmation dialog, skill store wired to real RepositorySourceRepository — 25 new tests across 6 test files, 1623 total tests across 166 test files.
Phase 24 complete: browser OAuth flow for skills — real popup-based OAuth authorization_code flow with PKCE (RFC 7636), cryptographic state validation, token exchange, /oauth/callback page, origin-validated postMessage, popup-close detection, 5-minute timeout, browser flow initiator wired into ChatRuntimeRunner and SkillStore — 20 new OAuth tests across 2 test files, 2085 total tests across 216 test files.
Phase 25 complete: browser OAuth flow hardening — wired real vault binding resolution (resolveBinding from vault-management-service) into ChatRuntimeRunner and SkillStore (replacing throwing stubs), switched browser runtime to persistent OAuth token store (createPersistentOAuthTokenStore, IndexedDB + vault encryption, per-skill scoping), added popup blocker detection (immediate fail-fast on window.open returning null), added binding resolution + persistent store + popup blocker tests — 5 new tests across 2 test files, 2090 total tests across 217 test files.
Phase 26 complete: provider-agnostic OAuth resolution in skill generation — new oauth-provider-resolution-service with well-known provider registry (15 providers: Google, GitHub, Microsoft, Slack, Spotify, Dropbox, Twitter/X, Discord, Facebook, LinkedIn, Notion, Atlassian, Zoom, Stripe, Twitch), automatic enrichment of incomplete OAuth manifests from registry, smart retry logic (OAuth gaps → user clarification, non-OAuth errors → LLM retry), extended tool response contract (success | needs_user_input | error), generateSkillWithContext for retry with user-provided OAuth data, strengthened validation (permission scope and OAuth scopes array must be non-empty), updated generation prompt with OAuth rules — 29 new resolution service tests + 13 new generation service tests, 2169 total tests across 219 test files.
Phase 27 complete: OS Loop Bridge integration contract — canonical bridge protocol types, single-port discovery (configured port, default `47832`), session management (handshake + auto-refresh), typed HTTP client for all bridge API routes, WebSocket event source with reconnect, event relay to RuntimeEventBus, Zustand bridge store, runtime orchestrator with MCP adapter, contract documentation — 107 new tests across 7 test files.
Phase 28 complete: Bridge status model, protocol launch & store integration — semantic BridgeStatus type (unknown/not_installed/not_running/available/outdated/handshake_failed/session_expired) with pure deriveBridgeStatus mapping function, custom protocol launch functions (osloop://open, focus, settings, ensure-server) with DI for testability, discovery protocolMatch flag for outdated detection, bridge store upgraded to BridgeStatus + loading flag + protocol launch actions — 30 new tests across 10 test files, 3621 total tests across 350 test files.
Recipe-first install logic complete: install decision module (`resolveInstallDecision` with recipe-first/custom-fallback/error decision tree), `installSource` field threaded through system_install_tool handler → policy rules (custom = elevated sensitivity) → approval metadata → approval UI (Curated Recipe / Custom Install badges) → periodic task scope (`allowedInstallSources`), README updated — 17 new tests across 4 test files, 4003 total tests across 397 test files.
Architecture documentation is locked.
