# OS Loop AI — Architecture Decision Records

> All decisions in this document have status **LOCKED**.
> Changes require explicit approval and a new ADR that supersedes the original.

---

## ADR-001: Single Next.js Project at Repository Root

- **Date**: 2026-03-22
- **Status**: LOCKED
- **Context**: The system needs a web application framework. Options included separating backend (NestJS) and frontend (Next.js) into distinct projects, or using a single Next.js application that handles both UI rendering and optional API routes.
- **Decision**: Single Next.js App Router project at the repository root. No separate backend project. No NestJS. No workspace tooling (pnpm workspaces, Turborepo, etc.).
- **Consequences**: All server-side code lives in Next.js API routes under `src/app/api/`. The browser runtime is the primary execution environment. Server-side code is minimal and optional. Deployment is a single Next.js application.

---

## ADR-002: IndexedDB via Dexie for Local Persistence

- **Date**: 2026-03-22
- **Status**: LOCKED
- **Context**: The agent needs persistent structured storage that works entirely in the browser without a server. Options included localStorage (too limited), SQLite via WASM (complexity, bundle size), and IndexedDB.
- **Decision**: IndexedDB accessed through the Dexie library for all local structured storage: conversations, messages, memories, agent documents, skills, vault entries, and settings.
- **Consequences**: All data models must be compatible with IndexedDB's key-value and indexed query model. Complex queries are handled in application code. Dexie provides a clean Promise-based API, schema versioning, and migration support. No SQL. No server-side database for baseline operation.

---

## ADR-003: Local Embeddings with @xenova/transformers

- **Date**: 2026-03-22
- **Status**: LOCKED
- **Context**: The memory system requires text embeddings for semantic search. Options included calling cloud embedding APIs (requires network, adds latency, costs money) or running embeddings locally in the browser.
- **Decision**: Use `@xenova/transformers` with the `Xenova/all-MiniLM-L6-v2` model. 384-dimensional embeddings. Model assets cached by the browser. Inference runs in a Web Worker.
- **Consequences**: First load downloads ~23MB of model assets (cached thereafter). Embedding generation is slightly slower than cloud APIs but has zero latency variance, zero cost, and works offline. All memory embeddings are 384-dimensional `Float32Array` values.

---

## ADR-004: Vector Search in Web Worker

- **Date**: 2026-03-22
- **Status**: LOCKED
- **Context**: Memory retrieval requires similarity search over stored embeddings. Options included a server-side vector database, a WASM-compiled vector index, or direct computation.
- **Decision**: Cosine similarity computed in a dedicated Web Worker over normalized `Float32Array` vectors loaded from IndexedDB. No external vector database. No WASM index library.
- **Consequences**: Search performance scales linearly with the number of stored memories. For typical personal agent use (thousands to low tens of thousands of entries), brute-force cosine similarity in a worker is fast enough. If scaling becomes an issue, an in-browser approximate nearest neighbor index can be added later without changing the interface.

---

## ADR-005: LLM Provider Abstraction (OpenAI + Gemini)

- **Date**: 2026-03-22
- **Status**: LOCKED
- **Context**: The agent must communicate with LLM providers for planning, generation, and decision-making. Coupling to a single vendor is unacceptable.
- **Decision**: Define an internal `LlmProvider` interface. Implement `OpenAiProvider` and `GeminiProvider` adapters. `ProviderRegistry` manages registration, lookup, and default selection. All runtime code interacts with the interface, never with vendor SDKs directly.
- **Consequences**: Adding a new provider requires only a new adapter implementing `LlmProvider`. Provider-specific features (function calling schemas, vision, etc.) are exposed through `LlmProviderCapabilities`. The runtime never imports `openai` or `@google/generative-ai` directly — only provider adapters do.

---

## ADR-006: Web Crypto Vault (PBKDF2 + AES-GCM)

- **Date**: 2026-03-22
- **Status**: LOCKED
- **Context**: Users need to store API keys and other secrets locally. These must be encrypted at rest and never transmitted.
- **Decision**: Use the Web Crypto API. Key derivation: PBKDF2 with 600,000 iterations, SHA-256, 256-bit output. Encryption: AES-GCM with 12-byte IV and 128-bit authentication tag. Derived key held in memory only while the vault is unlocked. Auto-lock on page unload or visibility change.
- **Consequences**: Secrets are safe at rest in IndexedDB. The vault requires a user-chosen passphrase. There is no recovery mechanism if the passphrase is lost — this is intentional (no server, no backup key). Secrets are never synced, even when sync is enabled.

---

## ADR-007: Zustand for State Management

- **Date**: 2026-03-22
- **Status**: LOCKED
- **Context**: The UI needs reactive state management for agent state, conversations, settings, vault status, and streaming events.
- **Decision**: Zustand stores for all client-side state. No Redux. No React Query. No Context-based global state.
- **Consequences**: Lightweight, minimal boilerplate. Stores are defined per domain (agent, chat, conversations, memory, skills, settings, vault). Stores can subscribe to the internal event bus for runtime updates. Persistence middleware (Dexie-backed) can be added per store.

---

## ADR-008: Tailwind CSS + shadcn/ui

- **Date**: 2026-03-22
- **Status**: LOCKED
- **Context**: The UI needs a design system with accessible, composable components.
- **Decision**: Tailwind CSS for utility-first styling. shadcn/ui for the component library (copied into the project, not imported as a dependency).
- **Consequences**: Full control over component source code. Components live in `src/components/ui/`. Consistent design tokens via Tailwind config. No runtime CSS-in-JS. No external component library version lock-in.

---

## ADR-009: Vitest + React Testing Library + MSW + Playwright

- **Date**: 2026-03-22
- **Status**: LOCKED
- **Context**: The project needs a testing strategy covering unit, integration, component, and end-to-end testing.
- **Decision**: Vitest for unit and integration tests (fast, ESM-native, compatible with the Next.js toolchain). React Testing Library for component tests. MSW (Mock Service Worker) for API mocking in tests. Playwright for end-to-end browser tests.
- **Consequences**: No Jest. Test files use `.test.ts` / `.test.tsx` suffixes. Vitest config at repository root. MSW handlers defined per test suite. Playwright tests live in a top-level `e2e/` directory.

---

## ADR-010: Internal Event Bus (28 Event Types)

- **Date**: 2026-03-22
- **Status**: LOCKED
- **Context**: The runtime loop produces events (thinking, tool execution, skill execution, streaming responses, etc.) that must be reflected in the UI and optionally logged for observability.
- **Decision**: Internal structured event bus implemented in the browser. Synchronous publish/subscribe. 90 named event types covering the full runtime lifecycle. Events are plain TypeScript objects, not a network protocol.
- **Consequences**: No SSE. No WebSocket for the agent loop (WebSocket is reserved for optional realtime voice). UI components subscribe to the event bus via Zustand store updates. Events can be logged to IndexedDB for replay and debugging. See [STREAMING_AND_OBSERVABILITY.md](./STREAMING_AND_OBSERVABILITY.md) for the complete event catalog.

---

## ADR-011: Optional Remote Services (Next.js API Routes + Supabase)

- **Date**: 2026-03-22
- **Status**: LOCKED
- **Context**: Some users want cross-device sync, marketplace access, and account features. These require server-side infrastructure.
- **Decision**: Next.js API routes handle optional remote features: authentication, sync, marketplace metadata/publication, and account/device coordination. Supabase provides the backend database, auth, and real-time subscriptions. All remote features are opt-in.
- **Consequences**: The local-only experience is complete and fully functional without any remote service. No Supabase client is initialized unless the user enables sync. All Supabase interactions go through Next.js API routes, never direct client-to-Supabase calls. No analytics or telemetry in local-only mode.

---

## ADR-012: Conversation Compaction

- **Date**: 2026-03-22
- **Status**: LOCKED
- **Context**: Long conversations accumulate tokens beyond what fits in an LLM context window. The system must compress older turns while preserving context.
- **Decision**: Threshold-based compaction. Default trigger: ~40 raw turns OR approximate token budget exceeded. Most recent 10 raw turns are always preserved uncompressed. Older turns are summarized into `ConversationCheckpointSummary` records. Checkpoint summaries preserve: goals, unresolved tasks, decisions, preferences, referenced tools, referenced skills, and memory candidates.
- **Consequences**: Compaction is additive — original messages are never deleted. Each compaction creates a new checkpoint; previous checkpoints remain. Compaction jobs are persistent and auditable. The planner context builder uses checkpoint summaries in place of compacted turns.

---

## ADR-013: Four Memory Categories

- **Date**: 2026-03-22
- **Status**: LOCKED
- **Context**: The agent needs persistent memory that survives across conversations. Different types of information have different retention, sensitivity, and retrieval characteristics.
- **Decision**: Four memory categories: **episodic** (events and interactions), **semantic** (facts and knowledge), **user** (user preferences and personal information), and **checkpoint** (compressed conversation history from compaction).
- **Consequences**: Each memory entry has a category, embedding, confidence score, importance score, and sensitivity level. User memories require a policy gate before persistence. Checkpoint memories are created automatically by the compaction engine. All categories are stored in IndexedDB with their 384-dimensional embeddings.

---

## ADR-014: Skill Resolution Policy

- **Date**: 2026-03-22
- **Status**: LOCKED
- **Context**: When the agent needs a capability, it must decide whether to use an existing skill, find one in the marketplace, or generate one locally.
- **Decision**: Mandatory resolution order: (1) check installed skills, (2) search marketplace, (3) generate a local skill. This order is not configurable.
- **Consequences**: The system favors reuse over generation. Marketplace skills benefit from community trust and review. Local generation is the last resort, producing draft skills that must pass validation before activation.

---

## ADR-015: Voice as Provider Capability

- **Date**: 2026-03-22
- **Status**: LOCKED
- **Context**: Voice interaction (speech-to-text, text-to-speech, realtime conversation) needs architectural placement. Options included a separate voice subsystem or modeling voice as capabilities of existing providers.
- **Decision**: Voice is modeled as provider capabilities: `VoiceInputCapability` (speech-to-text), `VoiceOutputCapability` (text-to-speech), and `RealtimeConversationCapability` (bidirectional voice). A provider may support none, some, or all voice capabilities.
- **Consequences**: No separate voice provider architecture. The `LlmProviderCapabilities` interface includes optional voice capability fields. The runtime checks capabilities at usage time. Providers that support voice (e.g., OpenAI Realtime) expose it through the same provider interface.

---

## ADR-016: Eight Agent Persistent Documents

- **Date**: 2026-03-22
- **Status**: LOCKED
- **Context**: The agent needs a stable, persistent identity and configuration that survives across sessions and conversations.
- **Decision**: Eight persistent documents define the agent: AgentProfile, IdentityDefinition, SoulDefinition, UserModel, PolicySet, AgentSettings, BootDefinition, and BootstrapDefinition. All stored in IndexedDB. All versioned.
- **Consequences**: The agent's identity is not ephemeral — it persists and evolves. The planner context always includes identity, soul, policies, and boot instructions. The UserModel evolves as the agent learns about the user, subject to policy gates. BootstrapDefinition handles first-run setup and never runs again. See [SOURCE_OF_TRUTH.md](./SOURCE_OF_TRUTH.md) for the complete document table.

---

## ADR-017: SkillWorkspace as Runtime Primitive

- **Date**: 2026-03-28
- **Status**: LOCKED
- **Context**: Skills that manage structured, persistent state (project tracking, note organization, multi-phase workflows) need a storage model beyond chat history and memory retrieval. Options included: (a) relying on `host.storage` key-value pairs, (b) embedding state in conversation messages, (c) a dedicated workspace primitive owned by the runtime.
- **Decision**: Introduce SkillWorkspace as a runtime-owned primitive. Three entities: `SkillWorkspace` (stateful instance), `SkillWorkspaceArtifact` (structured output with approval lifecycle), `SkillWorkspaceApprovalRef` (links workspace to approval requests). All persisted in IndexedDB via three tables. Managed via `SkillWorkspaceOperations` interface. Exposed to the agent via the `workspace_manage` tool. Skills declare workspace support in their manifest (`workspaceSupport: 'none' | 'optional' | 'required'`). The runtime — not the skill, not the bridge — owns workspace lifecycle.
- **Consequences**: Skills with structured state needs use workspaces instead of ad-hoc storage. The user can inspect, pause, resume, and archive any workspace. Workspace state is distinct from memory (operational vs. retrieval). The bridge explicitly does not manage workspaces (bridge contract section 23). Not all skills need workspaces — the default is `workspaceSupport: 'none'`. See [SKILL_WORKSPACE.md](./SKILL_WORKSPACE.md) for the full specification.

---

## ADR-018: Single-Tab-First Architecture (Multi-Tab Known Limitation)

- **Date**: 2026-03-29
- **Status**: LOCKED
- **Context**: The application uses IndexedDB via Dexie for all local persistence. IndexedDB itself supports cross-tab access, but there is no built-in write-locking mechanism to prevent concurrent mutations from multiple tabs. Potential race conditions include: duplicate reconciler runs, conflicting bridge session handshakes, and concurrent workspace state updates.
- **Decision**: OS Loop AI v1 is designed as a single-tab-first application. Multi-tab operation is not actively prevented but is not guaranteed safe. No `navigator.locks` or equivalent cross-tab coordination is used in v1. The reconciler, bridge session manager, and workspace lifecycle service all assume single-tab operation.
- **Consequences**: Users who open multiple tabs may experience inconsistent state in edge cases (e.g., two tabs running reconciliation simultaneously). A future version may add `navigator.locks` around critical sections: reconciler execution, bridge session handshake, and IndexedDB write batches. The `lockVersion` field on `SkillWorkspace` provides optimistic concurrency for workspace mutations but does not guard against cross-tab conflicts at the IndexedDB transaction level.
