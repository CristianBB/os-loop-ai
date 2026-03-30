# OS Loop AI — Skill Workspace

> Defines the SkillWorkspace runtime primitive: persistent structured state for skills, artifact management, and approval linkage.

---

## What Is SkillWorkspace?

SkillWorkspace is a **runtime-owned primitive** that gives skills persistent, structured, multi-instance state. A workspace is a named stateful context tied to a specific skill — for example, a project tracker skill may have one workspace per project.

Not all skills need workspaces. A calculator skill is stateless and declares `workspaceSupport: 'none'`. A note-taking skill might benefit from persistence but work without it (`'optional'`). A project management skill requires persistent state to function (`'required'`).

---

## Why It Exists

Before SkillWorkspace, skills had two options for state:

1. **Chat history** — state encoded in conversation messages. Lost on compaction, not structured, not queryable.
2. **Skill-scoped key-value storage** (`host.storage`) — flat, untyped, no lifecycle management, no artifact or approval model.

SkillWorkspace fills the gap: structured operational state with lifecycle management, artifact tracking, and approval integration — all without coupling to any specific skill domain.

---

## How It Differs from Memory

| Concern | Memory | SkillWorkspace |
|---------|--------|----------------|
| Purpose | Retrieval — find relevant past information | Operational — structured data the skill needs to function |
| Shape | Unstructured text with embeddings | Typed `Record<string, unknown>` with schema versioning |
| Access pattern | Semantic similarity search | Direct CRUD by workspace ID |
| Ownership | Agent (writes subject to policy gates) | Runtime (user and agent create/manage via tool) |
| Lifespan | Indefinite, confidence-decayed | Explicit lifecycle: active → paused → archived |
| Categories | Episodic, semantic, user, checkpoint | Single structured state per workspace + artifacts |

Memory and workspaces are complementary. The agent might store a memory "User prefers weekly reports" while the workspace holds the actual report data and task list.

---

## Why Runtime-Owned

The **runtime** — not the skill, not the bridge — owns workspace lifecycle:

- The runtime creates, persists, pauses, resumes, and archives workspaces.
- Skills read and write workspace state through governed host capabilities (`host.workspace`), never directly.
- The user can inspect, pause, or archive any workspace through the UI.
- The capability snapshot includes active workspaces so the agent knows current context.

This prevents skills from silently accumulating state and ensures the user maintains visibility and control.

---

## Not Bridge-Owned

Workspace CRUD executes entirely in the browser using IndexedDB. The bridge contract (section 23) explicitly states:

> *SkillWorkspace is a runtime primitive owned by the web application (os-loop-ai), not by the bridge.*

The bridge carries `skill_id` in `RequestContext` for provenance, but does not store, manage, or expose any workspace routes. If future iterations require bridge-side workspace awareness (e.g., persisting artifacts to the local filesystem), that would be a separate contract addition with explicit versioning.

---

## Data Model

### SkillWorkspace

| Field | Type | Description |
|-------|------|-------------|
| `id` | `UUIDv7` | Unique workspace identifier |
| `skillId` | `UUIDv7` | Owning skill |
| `name` | `string` | Human-readable workspace name |
| `description` | `string \| null` | Optional description |
| `status` | `'active' \| 'paused' \| 'archived'` | Lifecycle state |
| `metadata` | `Record<string, unknown>` | Skill-defined metadata |
| `state` | `Record<string, unknown>` | Skill-defined operational state |
| `currentPhase` | `string \| null` | Current execution phase (e.g., `'planning'`, `'execution'`) |
| `currentRole` | `string \| null` | Current agent role within the workspace |
| `createdAt` | `IsoDateString` | Creation timestamp |
| `updatedAt` | `IsoDateString` | Last modification timestamp |

Status transitions:

```
active ──→ paused ──→ active (resume)
   │                     │
   └──→ archived         └──→ archived
```

### SkillWorkspaceArtifact

A structured output produced within a workspace, subject to review/approval.

| Field | Type | Description |
|-------|------|-------------|
| `id` | `UUIDv7` | Unique artifact identifier |
| `workspaceId` | `UUIDv7` | Parent workspace |
| `skillId` | `UUIDv7` | Owning skill (must match workspace's skillId) |
| `type` | `string` | Artifact type (skill-defined, e.g., `'report'`, `'document'`) |
| `title` | `string` | Human-readable title |
| `status` | `SkillWorkspaceArtifactStatus` | Approval lifecycle state |
| `content` | `Record<string, unknown>` | Structured artifact content |
| `createdAt` | `IsoDateString` | Creation timestamp |
| `updatedAt` | `IsoDateString` | Last modification timestamp |

Artifact status lifecycle:

```
draft ──→ pending_approval ──→ approved
                           ──→ rejected
                           ──→ superseded
```

### SkillWorkspaceApprovalRef

An immutable link between a workspace and an approval request. Once created, it cannot be modified.

| Field | Type | Description |
|-------|------|-------------|
| `id` | `UUIDv7` | Unique reference identifier |
| `workspaceId` | `UUIDv7` | Parent workspace |
| `approvalId` | `UUIDv7` | Linked approval request |
| `kind` | `string` | Reference kind (e.g., `'artifact_review'`, `'phase_gate'`) |
| `createdAt` | `IsoDateString` | Creation timestamp |
| `updatedAt` | `IsoDateString` | Equal to `createdAt` (immutable) |

---

## Operations Contract

`SkillWorkspaceOperations` defines 14 operations:

| Operation | Description |
|-----------|-------------|
| `create(params)` | Create a new workspace for a skill |
| `list(skillId)` | List all workspaces for a skill |
| `get(workspaceId)` | Get a specific workspace |
| `update(workspaceId, params)` | Update workspace name, description, metadata, or state |
| `archive(workspaceId)` | Set status to `archived` |
| `pause(workspaceId)` | Set status to `paused` |
| `resume(workspaceId)` | Set status to `active` |
| `setCurrentPhase(workspaceId, phase)` | Update the current execution phase |
| `setCurrentRole(workspaceId, role)` | Update the current agent role |
| `listArtifacts(workspaceId)` | List all artifacts in a workspace |
| `createArtifact(params)` | Create an artifact (validates skillId matches workspace) |
| `updateArtifact(artifactId, params)` | Update artifact title, status, or content |
| `listApprovalRefs(workspaceId)` | List all approval refs for a workspace |
| `attachApprovalRef(params)` | Link a workspace to an approval request |

---

## Manifest Declaration

Skills declare workspace support in their manifest:

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `workspaceSupport` | `'none' \| 'optional' \| 'required'` | `'none'` | Whether the skill uses workspaces |
| `workspaceSchemaVersion` | `string \| null` | `null` | Semver version of the workspace state schema |

Decision guide:

| Use Case | workspaceSupport | Rationale |
|----------|------------------|-----------|
| Stateless computation (calculator, text transform) | `'none'` | No state to persist |
| Note-taking, data collection, iterative research | `'optional'` | Works standalone; enhanced with persistence |
| Project tracking, multi-phase workflows | `'required'` | Core value depends on persistent state |

`workspaceSchemaVersion` should be set when `workspaceSupport` is `'optional'` or `'required'`. It enables future state migration support.

---

## Current Workspace Binding

### Tool Execution Context

`ToolExecutionContext` includes an optional `workspaceId` field. When a workspace is active during a tool execution, the tool handler can resolve the workspace ID from context without requiring explicit arguments. This is runtime state, not chat-history inference.

### Capability Snapshot

`RuntimeCapabilitySnapshot` includes an `activeWorkspaces` array. Each entry contains:

- `workspaceId`, `skillId`, `skillName` — identity
- `name`, `status`, `currentPhase` — current state

This is formatted into the agent's prompt context via `formatCapabilitySnapshotForPrompt()`, allowing the agent to be aware of active workspaces when making decisions.

### Skill Summaries

Each skill summary in the capability snapshot includes its `workspaceSupport` value, allowing the agent to know which skills can use workspaces.

---

## Architecture

### Database Tables

| Table | Primary Key | Indexes | Purpose |
|-------|------------|---------|---------|
| `skillWorkspaces` | `id` | `skillId`, `status`, `name`, `createdAt` | Workspace instances |
| `skillWorkspaceArtifacts` | `id` | `workspaceId`, `skillId`, `status`, `createdAt` | Workspace artifacts |
| `skillWorkspaceApprovalRefs` | `id` | `workspaceId`, `approvalId`, `createdAt` | Workspace-to-approval links |

### Persistence Layer

- **Records**: `src/lib/db/records/skill-workspace-records.ts` — IndexedDB/Dexie record types
- **Mappers**: `src/lib/db/mappers/skill-workspace.mapper.ts` — Domain ↔ record conversion
- **Repositories**: Three Dexie repositories implementing `SkillWorkspaceRepository`, `SkillWorkspaceArtifactRepository`, `SkillWorkspaceApprovalRefRepository`

### Service

`SkillWorkspaceService` (`src/lib/skill-workspace/skill-workspace-service.ts`) implements `SkillWorkspaceOperations`. Constructor-injected with the three repository interfaces. Validates cross-entity integrity (e.g., artifact skillId must match workspace skillId).

### Tool Handler

`workspace_manage` (`src/lib/tools/handlers/runtime/workspace-manage.ts`) exposes all 14 operations to the agent via an action-discriminated interface. Registered in `registerDefaultTools` when workspace repositories are available.

### Store

`SkillWorkspaceStore` (`src/stores/skill-workspace-store.ts`) — Zustand vanilla store with React context provider (`src/stores/skill-workspace-store-context.ts`). Manages workspace list, selection, artifacts, and approval refs for the UI.

---

## File Index

| File | Purpose |
|------|---------|
| `src/types/skill-workspace.ts` | Domain types: `SkillWorkspace`, `SkillWorkspaceArtifact`, `SkillWorkspaceApprovalRef` |
| `src/types/skill-workspace-operations.ts` | Operations contract interface |
| `src/lib/skill-workspace/skill-workspace-service.ts` | Service implementation |
| `src/lib/db/schema.ts` | Database table definitions |
| `src/lib/db/records/skill-workspace-records.ts` | IndexedDB record types |
| `src/lib/db/mappers/skill-workspace.mapper.ts` | Domain ↔ record mappers |
| `src/lib/db/repositories/skill-workspace.repository.ts` | Workspace repository |
| `src/lib/db/repositories/skill-workspace-artifact.repository.ts` | Artifact repository |
| `src/lib/db/repositories/skill-workspace-approval-ref.repository.ts` | Approval ref repository |
| `src/lib/tools/handlers/runtime/workspace-manage.ts` | Tool handler |
| `src/stores/skill-workspace-store.ts` | Zustand store |
| `src/stores/skill-workspace-store-context.ts` | React context provider |
| `src/lib/runtime/runtime-capability-snapshot.ts` | Capability snapshot (includes `activeWorkspaces`) |
