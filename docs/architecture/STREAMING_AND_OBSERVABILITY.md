# OS Loop AI — Streaming and Observability

> Defines the internal event model, complete event catalog, UI state semantics, and thinking safety rules.

---

## Event Architecture

- Events are **internal structured objects** emitted within the browser runtime. They are not a network protocol — there is no SSE, no WebSocket for the agent loop.
- The **event bus** is a synchronous publish/subscribe system implemented in `src/lib/events/event-bus.ts`.
- **Subscribers** include:
  - **Zustand stores**: React to events and update UI state.
  - **Persistence layer**: Optionally logs events to IndexedDB for replay and debugging.
  - **Observability hooks**: Custom subscribers for monitoring or analytics (local only).

---

## Event Envelope

Every event emitted by the runtime conforms to this structure:

```typescript
interface RuntimeEvent {
  eventId: string;           // UUIDv7 — unique event identifier
  runId: string;             // Groups all events from a single runtime loop execution
  timestamp: string;         // ISO 8601 — when the event was emitted
  type: RuntimeEventType;    // One of 28 named event types
  payload: EventPayload;     // Type-specific payload (see catalog below)
}
```

- `runId` ties together all events from trigger to completion/failure of a single agent run.
- Events within a run are ordered by `timestamp`.
- `eventId` is globally unique across all runs.

---

## Complete Event Catalog

### Run Lifecycle

| Event Type | Payload | UI Behavior |
|---|---|---|
| `run.created` | `{ sessionId: string, trigger: 'user_message' \| 'system' \| 'scheduler' \| 'approval_response' }` | Initialize run state. Show activity indicator. |
| `run.status` | `{ status: string, message: string }` | Update run status display (e.g., "planning", "executing", "observing"). |
| `run.completed` | `{ summary: string, toolCallsExecuted: number, duration: number }` | Clear all active indicators. Show completion state. |
| `run.failed` | `{ error: string, recoverable: boolean, partialResults: boolean }` | Show error state. If `recoverable`, offer retry option. |

### Thinking

| Event Type | Payload | UI Behavior |
|---|---|---|
| `thinking.started` | `{}` | Show "thinking..." indicator with animation. |
| `thinking.updated` | `{ summary: string }` | Update thinking display with safe summary text. **Never contains raw chain-of-thought.** |
| `thinking.completed` | `{}` | Remove thinking indicator. Transition to next state. |

### Tool Execution

| Event Type | Payload | UI Behavior |
|---|---|---|
| `tool.started` | `{ toolId: string, toolName: string, args: Record<string, unknown> }` | Show tool execution card with tool name and arguments. |
| `tool.progress` | `{ toolId: string, progress: number, message: string }` | Update progress bar and status message on tool card. |
| `tool.completed` | `{ toolId: string, result: unknown, duration: number }` | Show tool result on card. Mark as completed. |
| `tool.failed` | `{ toolId: string, error: string, duration: number }` | Show error on tool card. Mark as failed. |

### Skill Execution

| Event Type | Payload | UI Behavior |
|---|---|---|
| `skill.started` | `{ skillId: string, skillName: string }` | Show skill execution card with skill name. |
| `skill.progress` | `{ skillId: string, progress: number, message: string }` | Update progress on skill card. |
| `skill.completed` | `{ skillId: string, result: unknown, duration: number }` | Show skill result. Mark as completed. |
| `skill.failed` | `{ skillId: string, error: string, duration: number }` | Show error on skill card. Mark as failed. |

### Marketplace Activity

| Event Type | Payload | UI Behavior |
|---|---|---|
| `marketplace.search.started` | `{ query: string }` | Show marketplace search indicator. |
| `marketplace.search.completed` | `{ resultCount: number, results: Array<{ id: string, name: string, description: string }> }` | Show search results summary. |
| `skill.install.started` | `{ skillId: string, skillName: string }` | Show skill installation progress indicator. |
| `skill.install.completed` | `{ skillId: string, skillName: string, version: string }` | Confirm installation success. |
| `skill.generate.started` | `{ description: string }` | Show skill generation progress indicator. |
| `skill.generate.completed` | `{ skillId: string, skillName: string }` | Confirm generation success. |

### Approval

| Event Type | Payload | UI Behavior |
|---|---|---|
| `approval.requested` | `{ action: string, reason: string, options: string[] }` | Show approval dialog. **Execution pauses** until resolved. |
| `approval.resolved` | `{ decision: string, resolvedBy: 'user' \| 'timeout' \| 'policy' }` | Dismiss approval dialog. Resume execution. |

### Assistant Message

| Event Type | Payload | UI Behavior |
|---|---|---|
| `assistant.message.started` | `{ messageId: string }` | Create message bubble in chat. Prepare for streaming content. |
| `assistant.message.delta` | `{ messageId: string, content: string }` | Append text chunk to message bubble. Render incrementally. |
| `assistant.message.completed` | `{ messageId: string, finalContent: string }` | Finalize message content. Persist to IndexedDB. Mark message as `completed`. |

### Memory and Compaction

| Event Type | Payload | UI Behavior |
|---|---|---|
| `memory.persisted` | `{ memoryId: string, category: string, summary: string }` | Subtle indicator (e.g., small icon pulse) showing a memory was saved. |
| `conversation.compacted` | `{ checkpointId: string, messagesCompacted: number }` | Subtle indicator showing compaction occurred. |

### Voice

| Event Type | Payload | UI Behavior |
|---|---|---|
| `voice.state.changed` | `{ state: 'idle' \| 'listening' \| 'processing' \| 'speaking' \| 'error', metadata?: Record<string, unknown> }` | Update voice UI: microphone state, waveform visualization, speaking indicator. |

---

## Thinking Events — Security Rule (Locked)

- `thinking.updated` events carry **safe summaries only**.
- The summary is generated by a separate formatting pass before emission.
- **Never exposed in thinking events**:
  - Raw chain-of-thought text from the LLM
  - Internal reasoning traces
  - System prompt content
  - Secret values or binding details
  - User model content
  - Policy content
- The summary is a short, user-friendly description of what the agent is currently considering (e.g., "Considering which tool to use for this task", "Reviewing conversation history").

---

## UI State Machine

The chat UI transitions through these states based on runtime events:

```
idle
  │
  ├── run.created ──→ thinking
  │                      │
  │                      ├── tool.started ──→ executing_tool
  │                      │                       │
  │                      │                       ├── tool.completed ──→ thinking (or receiving)
  │                      │                       └── tool.failed ──→ thinking (or failed)
  │                      │
  │                      ├── skill.started ──→ executing_skill
  │                      │                       │
  │                      │                       ├── skill.completed ──→ thinking (or receiving)
  │                      │                       └── skill.failed ──→ thinking (or failed)
  │                      │
  │                      ├── marketplace.search.started ──→ marketplace_activity
  │                      │                                      │
  │                      │                                      └── marketplace.search.completed ──→ thinking
  │                      │
  │                      ├── approval.requested ──→ approval_waiting
  │                      │                              │
  │                      │                              └── approval.resolved ──→ thinking
  │                      │
  │                      └── assistant.message.started ──→ receiving
  │                                                          │
  │                                                          ├── assistant.message.completed ──→ thinking (or idle)
  │                                                          └── run.failed ──→ failed
  │
  ├── run.completed ──→ idle
  └── run.failed ──→ failed
                       │
                       └── (user dismisses) ──→ idle
```

### State Descriptions

| State | Description | Visual |
|---|---|---|
| `idle` | No active run. Waiting for user input. | Empty input area, no indicators. |
| `thinking` | Agent is reasoning about next action. | Animated thinking indicator with safe summary text. |
| `executing_tool` | A tool is being executed. | Tool execution card with name, args, and progress. |
| `executing_skill` | A skill is being executed. | Skill execution card with name and progress. |
| `marketplace_activity` | Marketplace search or install in progress. | Marketplace activity indicator. |
| `approval_waiting` | Execution paused, waiting for user approval. | Approval dialog with action description and options. **Blocks all other UI state transitions until resolved.** |
| `receiving` | Assistant response is being streamed. | Message bubble with incrementally appearing text. |
| `completed` | Run finished successfully. | All indicators cleared. Final message visible. |
| `failed` | Run encountered an unrecoverable error. | Error banner with details and retry option (if recoverable). |

### Transition Rules

- Any state can transition to `failed` via `run.failed`.
- `approval_waiting` blocks the state machine until `approval.resolved` is received.
- Multiple tool/skill executions within a single run cycle through `thinking` → `executing_*` → `thinking` repeatedly.
- `receiving` may transition back to `thinking` if the agent decides to take further actions after responding.
