# OS Loop AI — Runtime Flow

> Defines the agent runtime loop, tool-based execution model, planner context composition, and provider architecture.

---

## Runtime Loop

The agent runtime executes entirely in the browser. Each run is triggered by a user message or a system event (e.g., scheduler, boot, approval response).

### Step-by-Step Execution

1. **Trigger**: User sends a message, or a system event fires (scheduler tick, boot sequence, approval response).
2. **Load agent state**: Read all 8 agent persistent documents from IndexedDB (AgentProfile, IdentityDefinition, SoulDefinition, UserModel, PolicySet, AgentSettings, BootDefinition, BootstrapDefinition).
3. **Load conversation context**: Fetch the active conversation's recent raw messages (last N turns, default 10) and any existing `ConversationCheckpointSummary` records.
4. **Retrieve relevant memories**: Embed the user's message using the local embedding provider. Execute vector search in the Web Worker. Return top-K results ranked by `similarity × importance`.
5. **Build planner context**: Assemble the full context for the LLM call (see Planner Context Builder below).
6. **Build tool definitions**: Convert registered tools into `ToolDefinition[]` for the LLM provider.
7. **Stream LLM response**: Call `LlmProvider.generateResponseStream(systemPrompt, messages, tools)`. The stream emits chunks:
   - `text_delta` — streamed assistant text
   - `tool_call_start` — beginning of a tool call with name
   - `tool_call_delta` — argument fragments for an in-progress tool call
   - `tool_call_end` — tool call finalized
   - `done` — stream complete with `stopReason` (`end_turn` or `tool_use`)
8. **Execute tool calls**: Process each completed tool call sequentially through the `ToolRegistry`:
   a. Resolve the tool handler from the registry by name.
   b. Evaluate policies via `evaluatePolicy()` — may deny or require approval.
   c. If approval required, create an `ApprovalRequest`, emit `approval.requested`, pause the run.
   d. Execute the tool handler with arguments and context.
   e. Persist the `AgentRunStep` to the database.
   f. Emit `tool.started`, `tool.completed`, or `tool.failed` events.
9. **Feed results back**: Append tool call results as messages to the conversation, then return to step 7 for the next LLM iteration.
10. **Finalize**: When `stopReason` is `end_turn` and no tool calls remain, the run completes. Emit `run.completed`.
11. **Post-run hooks** (after finalization):
    - If the conversation has no title, trigger async title generation.
    - Check compaction threshold; if exceeded, schedule a compaction job.

### Loop Constraints

- Maximum iterations per run: configurable, default 50.
- Each iteration emits runtime events.
- If max iterations are reached without completion, the system marks the run as failed with a truncation error.

---

## Tool-Based Execution Model

The LLM communicates actions exclusively through native tool calls. There is no decision JSON, action array, or structured plan output mode. The runtime only recognizes two types of LLM output:

1. **Tool calls** — resolved and executed through the `ToolRegistry`
2. **Natural language text** — streamed to the user as assistant messages

### Registered Tools

| Tool Name | Purpose |
|---|---|
| `self_modify_document` | Modify agent persistent documents (user_model, agent_profile, etc.) |
| `memory_write` | Persist a memory entry with embedding |
| `memory_search` | Search memories by semantic similarity |
| `agent_read_document` | Read an agent document's current state |
| `skill_execute` | Execute an installed skill |
| `skill_list_installed` | List all installed skills |
| `skill_install` | Install a skill from the marketplace |
| `skill_uninstall` | Uninstall/disable a skill |
| `skill_generate_local` | Generate a new local skill |
| `skill_update_local` | Update an existing local skill |
| `marketplace_search` | Search the marketplace for skills |
| `marketplace_get_details` | Get details about a marketplace skill |
| `request_approval` | Request user approval for a sensitive action |
| `conversation_compact` | Trigger conversation compaction |
| `local_datetime` | Get current date/time |
| `local_storage_inspector` | Inspect local storage state (sessions, memories, settings) |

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

All provider interfaces are defined in `src/types/providers.ts`. Runtime code imports only from this file.

### LlmProvider

```typescript
interface LlmProvider {
  readonly id: string;
  readonly name: string;
  readonly capabilities: LlmProviderCapabilities;

  generateResponse(
    systemPrompt: string,
    messages: NormalizedMessage[],
    tools: ToolDefinition[],
  ): Promise<LlmResponse>;

  generateResponseStream(
    systemPrompt: string,
    messages: NormalizedMessage[],
    tools: ToolDefinition[],
  ): AsyncGenerator<LlmResponseChunk>;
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

---

## Error Handling

| Error Source | Behavior |
|---|---|
| **LLM provider error** | Emit `run.failed` with error details. |
| **Tool execution error** | Capture error. Append as a tool result observation. Feed back to the LLM for recovery. |
| **Memory write error** | Log error. Do not interrupt the run. Emit a warning event. |
| **Compaction error** | Log error. Mark CompactionJob as failed. Do not interrupt the run. |
| **Runtime exception** | Emit `run.failed`. Persist all conversation state accumulated so far. |

### Thinking Events — Safety Rule

All `thinking.updated` events contain safe summaries only. Raw chain-of-thought, internal reasoning traces, and system prompt content are never exposed in events. A formatting pass generates safe summaries before emission.
