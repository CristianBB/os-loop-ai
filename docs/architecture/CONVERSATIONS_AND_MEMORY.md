# OS Loop AI — Conversations and Memory

> Defines conversation entities, compaction rules, memory model, and planner context composition.

---

## Conversation Entities

### ConversationSession

A conversation session is the top-level container for a chat thread. Sessions persist across browser restarts and are never implicitly deleted.

| Field | Type | Description |
|---|---|---|
| `id` | `string` (UUIDv7) | Stable identifier assigned at creation. Never changes. |
| `title` | `string \| null` | Display title. Null until generated or set by user. |
| `titleSource` | `'auto' \| 'user' \| null` | How the title was set. Null if no title. |
| `status` | `'active' \| 'archived'` | Active conversations appear in the main list. Archived conversations are hidden but queryable. |
| `createdAt` | `string` (ISO 8601) | Timestamp of session creation. |
| `updatedAt` | `string` (ISO 8601) | Timestamp of last modification (message, rename, archive). |
| `messageCount` | `number` | Total number of messages in the session. |
| `lastMessageAt` | `string \| null` (ISO 8601) | Timestamp of the most recent message. Null if no messages. |

### ConversationMessage

A single message within a conversation. Messages are immutable once completed (status transitions are the exception).

| Field | Type | Description |
|---|---|---|
| `id` | `string` (UUIDv7) | Unique message identifier. |
| `sessionId` | `string` | Foreign key to ConversationSession. |
| `role` | `'user' \| 'assistant' \| 'system' \| 'tool'` | Message author role. |
| `content` | `string` | Message text content. For streaming messages, updated as chunks arrive. |
| `status` | `'streaming' \| 'completed' \| 'failed'` | Lifecycle status. Assistant messages start as `streaming` and transition to `completed` or `failed`. User and system messages are always `completed`. |
| `toolCalls` | `ToolCall[] \| null` | Tool calls requested by the assistant in this message. |
| `toolResults` | `ToolResult[] \| null` | Results from tool execution (for `role: 'tool'` messages). |
| `metadata` | `Record<string, unknown> \| null` | Optional metadata (model used, token counts, latency). |
| `createdAt` | `string` (ISO 8601) | Timestamp of message creation. |
| `completedAt` | `string \| null` (ISO 8601) | Timestamp when status became `completed` or `failed`. |

### ConversationCheckpointSummary

A compressed representation of older conversation turns, created by the compaction engine.

| Field | Type | Description |
|---|---|---|
| `id` | `string` (UUIDv7) | Unique checkpoint identifier. |
| `sessionId` | `string` | Foreign key to ConversationSession. |
| `compactionJobId` | `string` | Foreign key to the CompactionJob that created this checkpoint. |
| `fromMessageId` | `string` | First message ID covered by this checkpoint. |
| `toMessageId` | `string` | Last message ID covered by this checkpoint. |
| `summary` | `CheckpointContent` | Structured summary (see below). |
| `createdAt` | `string` (ISO 8601) | Timestamp of checkpoint creation. |

#### CheckpointContent Structure

```typescript
interface CheckpointContent {
  goals: string[];                  // Active goals at the time of compaction
  unresolvedTasks: string[];        // Tasks mentioned but not completed
  decisions: string[];              // Notable decisions made during the compacted turns
  preferences: string[];            // User preferences learned or reinforced
  referencedTools: string[];        // Tool IDs used during the compacted turns
  referencedSkills: string[];       // Skill IDs used during the compacted turns
  memoryCandidates: string[];       // Potential memory entries extracted during compaction
  narrative: string;                // Free-text narrative summary of the compacted conversation
}
```

### ConversationCompactionJob

Tracks the execution of a compaction operation. Jobs are persistent and auditable.

| Field | Type | Description |
|---|---|---|
| `id` | `string` (UUIDv7) | Unique job identifier. |
| `sessionId` | `string` | Foreign key to ConversationSession. |
| `status` | `'pending' \| 'running' \| 'completed' \| 'failed'` | Job lifecycle status. |
| `triggerReason` | `string` | Why compaction was triggered (e.g., `'turn_threshold'`, `'token_budget'`, `'manual'`). |
| `messagesProcessed` | `number` | Number of messages included in the compaction. |
| `checkpointId` | `string \| null` | Foreign key to the resulting ConversationCheckpointSummary. Null if job failed. |
| `createdAt` | `string` (ISO 8601) | Timestamp of job creation. |
| `completedAt` | `string \| null` (ISO 8601) | Timestamp of job completion or failure. |
| `error` | `string \| null` | Error message if the job failed. |

### ConversationTitleGeneration

Title generation is not a separate entity — it is a behavior:

- **Trigger**: After the first meaningful exchange in a session (at least one user message and one completed assistant response).
- **Method**: Async LLM call using a low-cost model with a short prompt asking for a concise title.
- **Result**: Sets `ConversationSession.title` and `ConversationSession.titleSource = 'auto'`.
- **Override**: User can rename the session at any time, setting `titleSource = 'user'`. Once set to `'user'`, auto-generation does not overwrite.
- **Retry**: If title generation fails, the session remains untitled. Generation is retried on the next message.

---

## Conversation Rules (Locked)

1. Each conversation has a **stable session ID** (UUIDv7) assigned at creation. The ID never changes.
2. Messages are **persisted to IndexedDB immediately** upon creation.
3. Assistant messages transition: `streaming` → `completed` (or `streaming` → `failed`).
4. User and system messages are created with `status: 'completed'` immediately.
5. Operations supported: **create**, **read**, **rename** (update title), **archive**, **continue** (resume an existing session).
6. Archived conversations are hidden from the main list but **remain queryable** and can be unarchived.
7. **Soft delete only**. Hard delete is never the default behavior.
8. Auto-title after first meaningful exchange; user can rename at any time.
9. Conversations are ordered by `lastMessageAt` (most recent first) in the sidebar.

---

## Compaction Rules (Locked)

1. **Threshold**: Compaction triggers when raw turn count exceeds the configured limit (default: 40 turns) OR when the approximate token count of raw turns exceeds the configured budget.
2. **Preserve recent**: The most recent N raw turns (default: 10) are always preserved uncompressed. Compaction only processes older turns.
3. **Checkpoint creation**: Older turns are summarized into a `ConversationCheckpointSummary`. The checkpoint's `summary` field contains structured data preserving:
   - Goals active at the time
   - Unresolved tasks
   - Notable decisions
   - Learned preferences
   - Referenced tools and skills
   - Memory candidates
   - A narrative summary
4. **Original messages are never deleted**. Compaction is additive. The original messages remain in IndexedDB for audit, replay, or re-compaction.
5. **Checkpoints are additive**. Each compaction creates a new checkpoint. Previous checkpoints remain. If a conversation is compacted multiple times, it accumulates multiple checkpoint records covering different message ranges.
6. **CompactionJob records are persistent** and never deleted. They provide an audit trail of all compaction operations.
7. **Compaction uses an LLM call** to generate the structured summary. This call uses the same provider infrastructure as the runtime loop.

---

## Memory Model

### Memory Categories

| Category | Description | Source | Acceptance |
|---|---|---|---|
| `episodic` | Events, interactions, things that happened — "the user asked me to refactor the auth module on Tuesday" | Conversation extraction | Auto-accepted |
| `semantic` | Facts, knowledge, learned information — "the project uses PostgreSQL 15 in production" | Conversation extraction, agent learning | Auto-accepted |
| `user` | User preferences, patterns, personal information — "the user prefers concise responses" | Conversation extraction | Requires PolicySet gate |
| `checkpoint` | Compressed conversation history from compaction | Compaction engine | Auto-accepted (system-generated) |

### MemoryEntry

| Field | Type | Description |
|---|---|---|
| `id` | `string` (UUIDv7) | Unique memory identifier. |
| `category` | `'episodic' \| 'semantic' \| 'user' \| 'checkpoint'` | Memory category. |
| `content` | `string` | Human-readable memory content. |
| `embedding` | `Float32Array` | 384-dimensional embedding vector. |
| `confidence` | `number` (0–1) | How confident the system is in this memory's accuracy. |
| `importance` | `number` (0–1) | How important this memory is for future interactions. Used in retrieval ranking. |
| `sensitivity` | `'normal' \| 'sensitive' \| 'restricted'` | Data sensitivity classification. `restricted` memories are excluded from sync and export. |
| `sourceSessionId` | `string \| null` | Conversation session this memory was extracted from. |
| `sourceMessageId` | `string \| null` | Specific message this memory was extracted from. |
| `tags` | `string[]` | Free-form tags for categorization and filtering. |
| `accessCount` | `number` | Number of times this memory has been retrieved. |
| `lastAccessedAt` | `string \| null` (ISO 8601) | Timestamp of last retrieval. |
| `createdAt` | `string` (ISO 8601) | Timestamp of memory creation. |
| `updatedAt` | `string` (ISO 8601) | Timestamp of last modification. |

---

## Memory Operations

### Storage

All memory entries are stored in IndexedDB via Dexie. Each entry includes its embedding as a `Float32Array` in the same record. Dexie indexes on `category`, `sourceSessionId`, `importance`, and `createdAt` for efficient filtered queries.

### Embedding Generation

- **Model**: `Xenova/all-MiniLM-L6-v2` loaded via `@xenova/transformers`.
- **Dimensions**: 384.
- **Execution**: Runs in a dedicated Web Worker (`embedding.worker.ts`) to avoid blocking the main thread.
- **Caching**: Model assets are cached by the browser after first download (~23MB).
- **Normalization**: All embeddings are L2-normalized before storage to enable cosine similarity via dot product.

### Retrieval

1. Embed the query text using the embedding provider.
2. Send the query embedding to the vector search Web Worker (`vector-search.worker.ts`).
3. The worker loads all stored embeddings (or a filtered subset by category) from IndexedDB.
4. Compute cosine similarity (dot product of normalized vectors) between the query and each stored embedding.
5. Return top-K results (default K=10).
6. Re-rank results by `similarity × importance`.
7. Return the final ranked list to the caller.

### Acceptance Rules

| Category | Rule |
|---|---|
| `episodic` | Auto-accepted. No policy gate required. |
| `semantic` | Auto-accepted. No policy gate required. |
| `user` | Requires PolicySet check. The policy defines which types of user information can be stored and at what sensitivity level. If the policy rejects, the candidate is discarded. |
| `checkpoint` | Auto-accepted. Created by the compaction engine, not by runtime decisions. |

### Proposal Flow

1. During or after a runtime loop, the system identifies memory candidates from the conversation.
2. Each candidate is classified into a category.
3. Candidates are checked against the PolicySet acceptance rules.
4. Accepted candidates are embedded and persisted.
5. Rejected candidates are discarded (no record kept).
6. For each persisted memory, a `memory.persisted` event is emitted.

---

## Planner Context Composition

The planner context builder assembles the full input for the LLM. See [RUNTIME_FLOW.md](./RUNTIME_FLOW.md) for the complete slot table, budget guidance, and overflow rules.

In summary, the context includes:
1. Agent identity, soul, and boot instructions (mandatory, never trimmed)
2. Policies (mandatory, never trimmed)
3. User model
4. Tool and skill summaries
5. Checkpoint summaries (chronological, trimmable)
6. Retrieved memories (ranked, trimmable)
7. Recent raw conversation turns (mandatory minimum of 4 turns)
8. Active objective / current user message (mandatory, never trimmed)
