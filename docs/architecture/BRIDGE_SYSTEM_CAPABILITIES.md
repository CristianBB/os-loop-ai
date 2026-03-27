# Bridge System Capabilities

## Overview

The OS Loop Bridge exposes two system-level capabilities: `system_info` and `system_tools`. These capabilities are **bridge-only** — they require the bridge desktop companion to be running and connected. Without the bridge, the web app falls back to browser-based detection for OS info and shows "Bridge required" messaging for tool discovery, installation, and command execution.

## Capabilities

### system_info

Queries the local system for OS, shell, and package manager information.

**Endpoint:** `GET /api/v1/system/info`

**Response:**
- `os.platform` (macos | windows | linux), `os.arch`, `os.version`
- `shell.defaultShell` (e.g., `/bin/zsh`)
- `packageManagers[]` — name, available, path for each detected package manager

**Fallback without bridge:** The web app uses `navigator.platform` and `navigator.userAgent` for basic OS detection. This provides limited information compared to the bridge.

### system_tools

Discovers, installs, and manages local developer tools. This is the most privileged bridge capability.

**Endpoints:**
| Route | Method | Description |
|-------|--------|-------------|
| `/api/v1/system/tools` | GET | List all discovered tools |
| `/api/v1/system/tools/locate` | POST | Locate specific tools by name |
| `/api/v1/system/tools/install` | POST | Install a tool (approval-gated) |
| `/api/v1/system/commands/execute` | POST | Execute a command (approval-gated) |
| `/api/v1/system/commands/runs` | GET | List command/install runs |
| `/api/v1/system/commands/runs/:runId` | GET | Get run details with stdout/stderr |
| `/api/v1/system/commands/runs/:runId/terminate` | POST | Terminate a running command |

**Without bridge:** All system tool operations are unavailable. UI shows "Bridge required" messaging.

## Policy Rules

Defined in `src/lib/policy/rules/bridge-system-rules.ts`:

| Rule | Actions | Outcome |
|------|---------|---------|
| `system_read_info` | `system.get_os_info`, `system.list_tools`, `system.locate_tools` | Auto-allowed when bridge active; denied otherwise |
| `system_install_tool` | `system.install_tool` | **Requires user approval** when bridge active; denied otherwise |
| `system_execute_command` | `system.execute_command` | **Requires user approval** when bridge active; denied otherwise |
| `system_terminate_command` | `system.terminate_command_run` | Auto-allowed when bridge active; denied otherwise |

## Approval Flow

1. Agent issues a tool call (e.g., `system.install_tool`)
2. Policy engine evaluates → returns `require_user_approval`
3. Runtime creates `ApprovalRequest` with:
   - `action`: `system.install_tool` or `system.execute_command`
   - `reason`: Human-readable explanation
   - `gatedAction`: Structured payload with tool/command details
4. Runtime pauses the agent run and emits `approval.requested`
5. UI renders an approval card with structured summary:
   - Install: tool name, install method, package manager
   - Execute: command, arguments, working directory
6. User approves or denies
7. Runtime resumes or cancels the run

## Periodic Task Approval

Tasks that use system tools must be approved at creation/modification time:
- The scheduler policy rule checks `taskUsesSystemTools` context flag
- If true, returns `require_user_approval` with reason explaining the system tool scope
- Once approved, the task can execute bridge-backed operations on future runs without re-approval
- The system tool scope is persisted with the task definition

## WebSocket Events

The bridge emits real-time events for system operations:

| Event | Description |
|-------|-------------|
| `system.tool.inventory.updated` | Tool inventory changed |
| `system.tool.install.started` | Install operation began |
| `system.tool.install.progress` | Install progress update |
| `system.tool.install.completed` | Install succeeded |
| `system.tool.install.failed` | Install failed |
| `system.command.started` | Command execution began |
| `system.command.stdout` | Command stdout chunk |
| `system.command.stderr` | Command stderr chunk |
| `system.command.completed` | Command finished |
| `system.command.failed` | Command failed |
| `system.command.terminated` | Command was terminated |

Events are relayed from the bridge WebSocket to the internal `RuntimeEventBus` via `BridgeEventRelay`.

## UI Components

| Component | File | Purpose |
|-----------|------|---------|
| `SystemToolsPanel` | `src/components/bridge/system-tools-panel.tsx` | Lists discovered tools with status badges |
| `CommandRunsPanel` | `src/components/bridge/command-runs-panel.tsx` | Shows command/install execution history |
| `ApprovalCard` | `src/components/approvals/approval-card.tsx` | Renders human-readable approval titles for system operations |
| `ApprovalDetailPanel` | `src/components/approvals/approval-detail-panel.tsx` | Shows structured install/execute details |
| `approval-summary.ts` | `src/components/approvals/approval-summary.ts` | Pure functions to parse and format approval summaries |

## OS Detection Fallback

| Source | Method | Detail Level |
|--------|--------|--------------|
| Bridge (`system_info`) | `GET /api/v1/system/info` | Full: platform, arch, version, shell, package managers |
| Browser (fallback) | `navigator.platform` + `navigator.userAgent` | Limited: platform name only |

The capability snapshot exposes `osInfoSource: 'bridge' | 'browser_fallback'` so the agent knows which data quality to expect.
