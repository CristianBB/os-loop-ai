# OS Loop AI — Repository Structure

> Canonical directory layout for the single Next.js project.
> All file paths and conventions in this document are authoritative.

---

## Root Layout

```
walla-walla/
├── .github/
│   └── workflows/              # CI/CD pipelines
├── docs/
│   └── architecture/           # Architecture documentation (this directory)
├── e2e/                        # Playwright end-to-end tests
├── public/                     # Static assets served by Next.js
├── src/                        # All application source code
├── .env.example                # Environment variable template
├── .env.local                  # Local environment variables (gitignored)
├── .eslintrc.json              # ESLint configuration
├── .gitignore
├── .prettierrc                 # Prettier configuration
├── next.config.ts              # Next.js configuration
├── package.json
├── playwright.config.ts        # Playwright E2E test configuration
├── postcss.config.js           # PostCSS configuration (Tailwind)
├── tailwind.config.ts          # Tailwind CSS configuration
├── tsconfig.json               # TypeScript configuration
├── vitest.config.ts            # Vitest test configuration
└── README.md
```

---

## Source Directory (`src/`)

```
src/
├── app/                                # Next.js App Router
│   ├── layout.tsx                      # Root layout (providers, fonts, metadata)
│   ├── page.tsx                        # Landing / redirect to chat
│   ├── globals.css                     # Tailwind base + global styles
│   ├── chat/
│   │   ├── page.tsx                    # New conversation view
│   │   └── [sessionId]/
│   │       └── page.tsx                # Existing conversation view
│   ├── settings/
│   │   └── page.tsx                    # Agent settings, provider config, vault
│   ├── skills/
│   │   └── page.tsx                    # Skill management and marketplace
│   ├── memory/
│   │   └── page.tsx                    # Memory browser
│   └── api/                            # Optional remote API routes
│       ├── auth/
│       │   └── [...nextauth]/
│       │       └── route.ts            # Authentication (NextAuth.js)
│       ├── sync/
│       │   └── route.ts               # Bidirectional sync endpoint
│       ├── marketplace/
│       │   └── route.ts               # Marketplace search, metadata, publish
│       └── account/
│           └── route.ts               # Account and device coordination
│
├── components/
│   ├── ui/                             # shadcn/ui primitives (Button, Dialog, Input, etc.)
│   ├── chat/                           # Chat feature components
│   │   ├── chat-container.tsx          # Main chat area with message list + input
│   │   ├── chat-input.tsx              # Message input with voice toggle
│   │   ├── chat-message.tsx            # Single message bubble (user/assistant/system/tool)
│   │   ├── thinking-indicator.tsx      # Thinking state display
│   │   ├── tool-execution-card.tsx     # Tool execution display
│   │   ├── skill-execution-card.tsx    # Skill execution display
│   │   ├── approval-dialog.tsx         # Approval request UI
│   │   └── streaming-status.tsx        # Current run status indicator
│   ├── voice/                          # Voice interaction UI
│   │   ├── voice-button.tsx            # Voice input toggle
│   │   └── voice-visualizer.tsx        # Audio waveform / state display
│   ├── sidebar/                        # Conversation list and navigation
│   │   ├── conversation-list.tsx       # List of conversations
│   │   ├── conversation-item.tsx       # Single conversation entry
│   │   └── sidebar-container.tsx       # Sidebar wrapper with create/search
│   ├── skills/                         # Skill management UI
│   │   ├── skill-list.tsx              # Installed skills list
│   │   ├── skill-card.tsx              # Skill display card
│   │   ├── skill-editor.tsx            # Skill draft/edit UI
│   │   └── marketplace-browser.tsx     # Marketplace search and install
│   ├── memory/                         # Memory browser UI
│   │   ├── memory-list.tsx             # Memory entries list
│   │   └── memory-detail.tsx           # Single memory entry detail
│   └── layout/                         # App shell
│       ├── app-shell.tsx               # Main layout with sidebar + content
│       ├── header.tsx                  # Top bar
│       └── providers.tsx               # React context providers wrapper
│
├── hooks/
│   ├── use-agent-runtime.ts            # Hook into the agent runtime loop
│   ├── use-chat-stream.ts             # Subscribe to chat streaming events
│   ├── use-conversations.ts           # Conversation CRUD operations
│   ├── use-memory.ts                  # Memory query and management
│   ├── use-skills.ts                  # Skill lifecycle operations
│   ├── use-vault.ts                   # Vault unlock/lock and secret management
│   └── use-voice.ts                   # Voice input/output state
│
├── stores/
│   ├── agent.store.ts                 # Agent documents and runtime state
│   ├── chat.store.ts                  # Current chat session state and streaming
│   ├── conversations.store.ts         # Conversation list and metadata
│   ├── memory.store.ts                # Memory entries and search results
│   ├── skills.store.ts                # Installed skills and marketplace state
│   ├── settings.store.ts             # User-facing settings
│   └── vault.store.ts                # Vault lock state (never stores secrets)
│
├── lib/
│   ├── runtime/                       # Agent runtime loop
│   │   ├── runtime-loop.ts            # Main loop: load → decide → execute → observe
│   │   ├── planner-context-builder.ts # Builds LLM context from all sources
│   │   └── decision-executor.ts       # Executes normalized decisions
│   ├── providers/                     # LLM provider abstractions
│   │   ├── interfaces.ts             # LlmProvider, Capabilities, EmbeddingProvider, Registry
│   │   ├── openai-provider.ts        # OpenAI adapter
│   │   ├── gemini-provider.ts        # Gemini adapter
│   │   ├── provider-registry.ts      # Provider registration and lookup
│   │   └── embedding-provider.ts     # Local embedding provider (Xenova)
│   ├── conversations/                 # Conversation management
│   │   ├── conversation-manager.ts   # CRUD, archive, continue
│   │   ├── compaction-engine.ts      # Compaction logic and checkpoint creation
│   │   └── title-generator.ts        # Auto-title generation
│   ├── memory/                        # Memory subsystem
│   │   ├── memory-manager.ts         # CRUD, proposal acceptance, policy checks
│   │   ├── memory-retriever.ts       # Query embedding, search, re-rank
│   │   └── embedding-worker.ts       # Web Worker entry point for embedding generation
│   ├── skills/                        # Skill lifecycle
│   │   ├── skill-manager.ts          # CRUD, lifecycle transitions
│   │   ├── skill-validator.ts        # Validation engine
│   │   ├── skill-executor.ts         # Sandboxed skill execution
│   │   └── marketplace-client.ts     # Marketplace API client
│   ├── vault/                         # Vault and bindings
│   │   ├── vault-manager.ts          # Encrypt, decrypt, lock, unlock
│   │   ├── crypto-utils.ts           # PBKDF2, AES-GCM wrappers
│   │   └── binding-resolver.ts       # Resolve bindings at execution time
│   ├── db/                            # Dexie database
│   │   ├── database.ts               # Dexie instance and table definitions
│   │   ├── schema.ts                 # Schema version definitions
│   │   └── migrations.ts             # Migration upgrade functions
│   ├── events/                        # Internal event system
│   │   ├── event-bus.ts              # Publish/subscribe event bus
│   │   └── event-types.ts            # All 28 event type definitions
│   ├── sync/                          # Optional sync
│   │   ├── sync-manager.ts           # Pull-then-push sync logic
│   │   └── conflict-resolver.ts      # Last-write-wins conflict resolution
│   └── workers/                       # Web Worker entry points
│       ├── vector-search.worker.ts   # Cosine similarity search worker
│       └── embedding.worker.ts       # Embedding generation worker
│
└── types/
    ├── agent.ts                       # AgentProfile, IdentityDefinition, SoulDefinition, etc.
    ├── conversation.ts               # ConversationSession, ConversationMessage, etc.
    ├── memory.ts                     # MemoryEntry, MemoryCategory, MemoryQuery
    ├── skill.ts                      # Skill, SkillManifest, SkillSourceType, SkillLifecycleState
    ├── vault.ts                      # Secret, Binding, VaultState
    ├── events.ts                     # RuntimeEvent, RuntimeEventType, event payloads
    └── providers.ts                  # LlmProvider, Capabilities, EmbeddingProvider
```

---

## File Naming Conventions

| Rule | Example |
|---|---|
| All source files use **kebab-case** | `conversation-manager.ts`, `chat-message.tsx` |
| React components use **PascalCase** export names | `export function ChatMessage()` in `chat-message.tsx` |
| Store files use `.store.ts` suffix | `agent.store.ts` |
| Worker files use `.worker.ts` suffix | `vector-search.worker.ts` |
| Test files use `.test.ts` / `.test.tsx` suffix | `conversation-manager.test.ts` |
| Type definition files live in `src/types/` | `conversation.ts` |
| One primary export per file | Barrel `index.ts` only at module boundaries |

---

## Configuration Files

| File | Purpose |
|---|---|
| `next.config.ts` | Next.js configuration: webpack customization for Web Workers, headers, redirects |
| `tailwind.config.ts` | Tailwind CSS theme, design tokens, content paths |
| `tsconfig.json` | TypeScript strict mode, path aliases (`@/` → `src/`), target ES2022 |
| `vitest.config.ts` | Vitest configuration: jsdom environment, coverage thresholds, setup files |
| `playwright.config.ts` | Playwright configuration: browsers, base URL, test directory (`e2e/`) |
| `.eslintrc.json` | ESLint: Next.js rules, TypeScript rules, import order |
| `.prettierrc` | Prettier: single quotes, trailing commas, 100 print width |
| `postcss.config.js` | PostCSS: Tailwind CSS and autoprefixer plugins |
| `package.json` | Dependencies, scripts, metadata |
| `.env.example` | Template for environment variables (API keys, optional sync config) |
