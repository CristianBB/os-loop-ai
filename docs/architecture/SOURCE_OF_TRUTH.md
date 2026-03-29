# OS Loop AI — Source of Truth

> This is the master reference document for OS Loop AI.
> All other architecture documents, all code, and all implementation decisions are subordinate to this file.
> If code conflicts with this document, this document wins.

## Document Hierarchy

1. **SOURCE_OF_TRUTH.md** (this file) — supreme authority
2. **DECISIONS.md** — locked architecture decision records
3. **Other architecture docs** — detailed specifications per subsystem
4. **Code** — implementation of the above

---

## Product Identity

OS Loop AI is a **persistent agent operating system** running primarily in the user's browser.

- It is not a chatbot wrapper. The agent has persistent identity, long-term memory, autonomous skills, and a continuous relationship with the user across sessions.
- The **browser is the primary runtime**. The agent loop, conversations, memory, skills, scheduler, vault, approvals, observability, replay, and UI all execute locally in the browser.
- **Remote services are optional**. Sync, marketplace metadata, account management, and publication use Next.js API routes and Supabase, but are never required for baseline product functionality.
- **Signed-out local-only mode is the default experience**. No account creation, no network requests, no remote dependencies — unless the user explicitly opts in.

---

## Agent Persistent Documents

The agent's identity, behavior, and configuration are defined by 8 persistent documents stored locally in IndexedDB via Dexie. Each is a single JSON document keyed by type.

| Document | Purpose | Mutability | Storage |
|---|---|---|---|
| **AgentProfile** | Public-facing name, avatar, bio, display preferences | User-editable | IndexedDB |
| **IdentityDefinition** | Core identity traits, role definition, behavioral anchors that shape how the agent presents itself | User-editable, agent-readable | IndexedDB |
| **SoulDefinition** | Principles, values, ethical boundaries, tone guidelines, personality constraints | User-editable, agent-readable | IndexedDB |
| **UserModel** | Agent's accumulated understanding of the user: preferences, context, communication patterns, expertise areas | Agent-writable with policy gate | IndexedDB |
| **PolicySet** | Rules governing agent behavior: memory acceptance thresholds, tool approval requirements, data sensitivity classifications, autonomy limits | User-editable | IndexedDB |
| **AgentSettings** | Runtime configuration: default LLM provider, model selection, temperature, max tokens, voice settings, compaction thresholds | User-editable | IndexedDB |
| **BootDefinition** | Instructions executed on every agent boot: system prompt preamble, mandatory context injection, startup behaviors | User-editable | IndexedDB |
| **BootstrapDefinition** | First-run initialization sequence: onboarding flow, initial document population, default skill installation | System-managed, executes once | IndexedDB |

### Document Behavior Rules

- All 8 documents are loaded into the agent runtime at boot.
- `IdentityDefinition`, `SoulDefinition`, and `BootDefinition` are injected into every planner context.
- `UserModel` is updated by the agent during runtime, subject to `PolicySet` rules.
- `BootstrapDefinition` runs exactly once on first launch, then marks itself as completed.
- All documents support versioning: each write creates a new version with a timestamp. Previous versions are retained for rollback.

---

## Locked Technical Decisions

The following decisions are final. See [DECISIONS.md](./DECISIONS.md) for rationale and consequences.

- **Project structure**: Single Next.js App Router project at the repository root. No separate backend. No workspace tooling.
- **Local persistence**: IndexedDB via Dexie for all structured storage. No SQLite. No server-side database for baseline operation.
- **Local embeddings**: `@xenova/transformers` with `Xenova/all-MiniLM-L6-v2` model. 384 dimensions. Runs entirely in the browser.
- **Vector search**: Cosine similarity computed in a dedicated Web Worker over normalized vectors. No external vector database.
- **LLM providers**: OpenAI and Gemini. Both behind internal `LlmProvider` interface. `ProviderRegistry` manages available providers.
- **Voice architecture**: Voice is a provider capability (`VoiceInputCapability`, `VoiceOutputCapability`, `RealtimeConversationCapability`), not a separate subsystem.
- **Vault**: Web Crypto API with PBKDF2 key derivation and AES-GCM encryption. Browser-local only. Secrets never leave the device.
- **State management**: Zustand stores for all client-side state.
- **UI framework**: Tailwind CSS and shadcn/ui component library.
- **Testing**: Vitest for unit and integration tests. React Testing Library for component tests. MSW for API mocking. Playwright for end-to-end tests.
- **Streaming**: Internal structured event bus in the browser. 90 named event types. No SSE or WebSocket for the agent runtime loop.
- **Remote services**: Next.js API routes and Supabase. Optional only. Activated when user creates an account and enables sync.
- **Conversation compaction**: Threshold-based with configurable turn count and token budget. Checkpoints are additive and auditable.
- **Memory**: Four categories — episodic, semantic, user, checkpoint. All stored locally with embeddings.
- **Skill resolution**: Installed skills first, marketplace second, local generation last. Order is mandatory.
- **Skill workspaces**: Runtime-owned structured state for skills. Persisted in IndexedDB via three tables (`skillWorkspaces`, `skillWorkspaceArtifacts`, `skillWorkspaceApprovalRefs`). Not bridge-owned. Skills declare workspace support in their manifest (`none`/`optional`/`required`).

---

## Architecture Document Index

| Document | Purpose |
|---|---|
| [SOURCE_OF_TRUTH.md](./SOURCE_OF_TRUTH.md) | This file. Master reference. |
| [DECISIONS.md](./DECISIONS.md) | Locked architecture decision records with rationale |
| [REPOSITORY_STRUCTURE.md](./REPOSITORY_STRUCTURE.md) | Canonical directory layout and file conventions |
| [RUNTIME_FLOW.md](./RUNTIME_FLOW.md) | Agent runtime loop, tool-based execution model, provider interfaces, planner context |
| [CONVERSATIONS_AND_MEMORY.md](./CONVERSATIONS_AND_MEMORY.md) | Conversation entities, compaction rules, memory model, retrieval |
| [SKILLS_AND_MARKETPLACE.md](./SKILLS_AND_MARKETPLACE.md) | Skill lifecycle, marketplace operations, resolution policy |
| [VAULT_AND_BINDINGS.md](./VAULT_AND_BINDINGS.md) | Secret management, encryption, binding model |
| [SYNC_AND_REMOTE_SERVICES.md](./SYNC_AND_REMOTE_SERVICES.md) | Optional remote layer, sync model, local-only guarantees |
| [STREAMING_AND_OBSERVABILITY.md](./STREAMING_AND_OBSERVABILITY.md) | Internal event catalog, UI state machine, thinking safety rules |
| [SKILL_WORKSPACE.md](./SKILL_WORKSPACE.md) | Skill workspace model, runtime operations, persistence, tool integration |
