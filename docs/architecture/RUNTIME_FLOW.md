# OS Loop AI — Runtime Flow

> Defines the agent runtime loop, normalized decision set, planner context composition, and provider architecture.

---

## Runtime Loop

The agent runtime executes entirely in the browser. Each run is triggered by a user message or a system event (e.g., scheduler, boot).

### Step-by-Step Execution

1. **Trigger**: User sends a message, or a system event fires (scheduler tick, boot sequence, approval response).
2. **Load agent state**: Read all 8 agent persistent documents from IndexedDB (AgentProfile, IdentityDefinition, SoulDefinition, UserModel, PolicySet, AgentSettings, BootDefinition, BootstrapDefinition).
3. **Load conversation context**: Fetch the active conversation's recent raw messages (last N turns, default 10) and any existing `ConversationCheckpointSummary` records.
4. **Retrieve relevant memories**: Embed the user's message using the local embedding provider. Execute vector search in the Web Worker. Return top-K results ranked by `similarity × importance`.
5. **Build planner context**: Assemble the full context for the LLM call (see Planner Context Builder below).
6. **Send to LLM provider**: Call `LlmProvider.generateStream()` or `LlmProvider.generateDecisions()` via the `ProviderRegistry`.
7. **Receive decisions**: Parse the LLM response into normalized `Decision` objects.
8. **Execute decisions**: Process each decision sequentially through the `DecisionExecutor`. Emit runtime events for each execution step.
9. **Observe results**: Collect execution results (tool outputs, skill outputs, errors). Append assistant messages and tool results to the conversation.
10. **Continue or finalize**: If the decision set includes `finalize_run`, end the loop. Otherwise, feed results back to step 5 for re-planning.
11. **Post-run hooks** (after finalize):
    - If the conversation has no title, trigger async title generation.
    - Check compaction threshold; if exceeded, schedule a compaction job.
    - Scan conversation for memory candidates; propose to memory manager.

### Loop Constraints

- Maximum iterations per run: configurable, default 10.
- Each iteration emits `run.status` events.
- If max iterations are reached without `finalize_run`, the system forces finalization and emits `run.completed` with a truncation note.

---

## Normalized Decision Set

The LLM returns one or more decisions per iteration. Each decision has a `type` and a typed `payload`.

| Decision Type | Payload | Behavior |
|---|---|---|
| `respond` | `{ content: string }` | Stream assistant response text to the conversation. Emits `assistant.message.started`, `assistant.message.delta`, `assistant.message.completed`. |
| `tool` | `{ toolId: string, args: Record<string, unknown> }` | Execute a registered tool. Emits `tool.started`, `tool.progress`, `tool.completed` or `tool.failed`. Result fed back as observation. |
| `skill` | `{ skillId: string, args: Record<string, unknown> }` | Execute an installed skill. Emits `skill.started`, `skill.progress`, `skill.completed` or `skill.failed`. Result fed back as observation. |
| `memory_write` | `{ category: MemoryCategory, content: string, metadata: Record<string, unknown> }` | Persist a memory entry with embedding. Subject to PolicySet acceptance rules. Emits `memory.persisted`. |
| `conversation_compact` | `{}` | Trigger compaction of the current conversation. Emits `conversation.compacted` on completion. |
| `marketplace_search` | `{ query: string, filters?: Record<string, unknown> }` | Search the marketplace for skills. Emits `marketplace.search.started`, `marketplace.search.completed`. Results fed back as observation. |
| `skill_install` | `{ marketplaceSkillId: string }` | Install a skill from the marketplace. Emits `skill.install.started`, `skill.install.completed`. |
| `skill_generate_local` | `{ description: string, constraints?: string[] }` | Generate a new local skill. Creates a draft, validates, and activates. Emits `skill.generate.started`, `skill.generate.completed`. |
| `skill_update_local` | `{ skillId: string, changes: Record<string, unknown> }` | Update an existing local skill. Triggers re-validation. |
| `self_modify_document` | `{ documentType: AgentDocumentType, patch: Record<string, unknown> }` | Modify one of the 8 agent persistent documents. Subject to PolicySet rules. Creates a new version. |
| `request_approval` | `{ action: string, reason: string, options: string[] }` | Pause execution and request user approval. Emits `approval.requested`. Loop suspends until `approval.resolved`. |
| `finalize_run` | `{}` | End the current runtime loop. Emits `run.completed`. |

---

## Planner Context Builder

The planner context is assembled from multiple sources with a token budget to fit within the LLM's context window.

| Slot | Source | Budget Guidance | Priority |
|---|---|---|---|
| System preamble | IdentityDefinition + SoulDefinition + BootDefinition | ~500 tokens | Mandatory (never trimmed) |
| Policies | PolicySet | ~200 tokens | Mandatory (never trimmed) |
| User model | UserModel | ~200 tokens | High |
| Tool summaries | Installed tools: name + one-line description | ~400 tokens | High |
| Skill summaries | Active skills: name + description + capabilities | ~400 tokens | High |
| Checkpoint summaries | ConversationCheckpointSummary records (chronological) | ~800 tokens | Medium |
| Retrieved memories | Top-K from vector search, ranked by similarity × importance | ~600 tokens | Medium |
| Recent raw turns | Last N conversation messages (user + assistant + tool results) | 2000–4000 tokens | Mandatory (minimum 4 turns never trimmed) |
| Active objective | Current user message + system context (trigger info) | ~200 tokens | Mandatory (never trimmed) |

### Overflow Rules

When the total exceeds the model's context window minus a response budget:

1. Trim checkpoint summaries (keep most recent, drop oldest).
2. Trim retrieved memories (keep highest-ranked, drop lowest).
3. Reduce user model to a compressed summary.
4. Never reduce recent raw turns below the minimum window (4 turns).
5. Never trim system preamble, policies, or active objective.

---

## Provider Architecture

All provider interfaces are defined in `src/lib/providers/interfaces.ts`. Runtime code imports only from this file.

### LlmProvider

```typescript
interface LlmProvider {
  readonly id: string;
  readonly name: string;
  readonly capabilities: LlmProviderCapabilities;

  generateStream(context: PlannerContext): AsyncGenerator<StreamChunk>;
  generateDecisions(context: PlannerContext): Promise<Decision[]>;
}
```

### LlmProviderCapabilities

```typescript
interface LlmProviderCapabilities {
  streaming: boolean;
  functionCalling: boolean;
  vision: boolean;
  maxContextTokens: number;
  voiceInput?: VoiceInputCapability;
  voiceOutput?: VoiceOutputCapability;
  realtimeConversation?: RealtimeConversationCapability;
}
```

### Voice Capabilities

```typescript
interface VoiceInputCapability {
  supportedFormats: string[];   // e.g., ['audio/webm', 'audio/wav']
  transcribe(audio: Blob): Promise<string>;
}

interface VoiceOutputCapability {
  supportedVoices: string[];    // e.g., ['alloy', 'echo', 'nova']
  synthesize(text: string, voice: string): Promise<Blob>;
}

interface RealtimeConversationCapability {
  connect(config: RealtimeConfig): Promise<RealtimeSession>;
}

interface RealtimeConfig {
  voice: string;
  model: string;
  instructions: string;
}

interface RealtimeSession {
  send(audio: Blob): void;
  onAudio: (callback: (audio: Blob) => void) => void;
  onTranscript: (callback: (text: string) => void) => void;
  onInterruption: (callback: () => void) => void;
  close(): void;
}
```

### EmbeddingProvider

```typescript
interface EmbeddingProvider {
  readonly model: string;         // 'Xenova/all-MiniLM-L6-v2'
  readonly dimensions: number;    // 384

  embed(text: string): Promise<Float32Array>;
  embedBatch(texts: string[]): Promise<Float32Array[]>;
}
```

### ProviderRegistry

```typescript
interface ProviderRegistry {
  register(provider: LlmProvider): void;
  get(id: string): LlmProvider | undefined;
  getDefault(): LlmProvider;
  setDefault(id: string): void;
  list(): LlmProvider[];
  listCapabilities(): Map<string, LlmProviderCapabilities>;
  getEmbeddingProvider(): EmbeddingProvider;
}
```

---

## Error Handling

| Error Source | Behavior |
|---|---|
| **LLM provider error** | Retry with exponential backoff (max 2 retries). If all retries fail, emit `run.failed` with error details. |
| **Tool execution error** | Capture error. Append as a tool result observation. Feed back to the planner for recovery. |
| **Skill execution error** | Capture error. Append as a skill result observation. Feed back to the planner for recovery. |
| **Memory write error** | Log error. Do not interrupt the run. Emit a warning event. |
| **Compaction error** | Log error. Mark CompactionJob as failed. Do not interrupt the run. |
| **Runtime exception** | Emit `run.failed`. Persist all conversation state accumulated so far. |

### Thinking Events — Safety Rule

All `thinking.updated` events contain safe summaries only. Raw chain-of-thought, internal reasoning traces, and system prompt content are never exposed in events. A formatting pass generates safe summaries before emission.
