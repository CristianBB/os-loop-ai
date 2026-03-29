# Bridge System Capabilities

## Overview

The OS Loop Bridge exposes two system-level capabilities: `system_info` and `system_tools`. These capabilities are **bridge-only** — they require the bridge desktop companion to be running and connected. Without the bridge, the web app falls back to browser-based detection for OS info and shows "Bridge required" messaging for tool discovery, installation, and command execution.

## Port and Reconnect Model

The bridge uses a fixed configured localhost port rather than port scanning.

- Default port: `47832`
- The port is configurable in both the native bridge UI and the web Settings UI.
- The web app persists the configured port and reuses it for future health checks, handshake, and reconnect attempts.
- Automatic reconnect only runs when the user previously configured the bridge and auto reconnect is enabled.
- Manual disconnect clears the live browser-side session and stops auto reconnect until the user reconnects again.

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
| `/api/v1/system/tools/recipes` | GET | List install recipe catalog |
| `/api/v1/system/tools/recipes/resolve` | POST | Resolve best recipe for platform |
| `/api/v1/system/commands/execute` | POST | Execute a command (approval-gated) |
| `/api/v1/system/commands/runs` | GET | List command/install runs |
| `/api/v1/system/commands/runs/:runId` | GET | Get run details with stdout/stderr |
| `/api/v1/system/commands/runs/:runId/terminate` | POST | Terminate a running command |
| `/api/v1/system/permissions/commands` | GET | List whitelist rules |
| `/api/v1/system/permissions/commands/:ruleId` | GET | Get whitelist rule detail |
| `/api/v1/system/permissions/commands/:ruleId` | DELETE | Revoke a whitelist rule |
| `/api/v1/system/permissions/prompts/:requestId/resolve` | POST | Resolve a pending permission prompt |
| `/api/v1/system/jobs` | GET | List all persisted jobs (across restarts) |
| `/api/v1/system/jobs/:jobId` | GET | Get job detail with recovery hints |
| `/api/v1/bridge/runtime` | GET | Get bridge runtime config (port, tray, timeout) |

**Without bridge:** All system tool operations are unavailable. UI shows "Bridge required" messaging.

## Install Recipe System

### Recipe Catalog Purpose

The bridge maintains a curated catalog of install recipes for known developer tools (e.g., git, node, ripgrep, docker). Each recipe is platform-aware, architecture-aware, and defines multiple install methods (one per supported package manager). Recipes eliminate the risk of the AI agent proposing incorrect or dangerous install commands for well-known tools. The catalog is served by the bridge via `GET /api/v1/system/tools/recipes`.

### Recipe Resolution Flow

1. Agent calls `system_list_install_recipes` to see available recipes in the catalog.
2. Agent calls `system_resolve_install_recipe` with `toolId`, `platform`, `architecture`, and `availablePackageManagers`.
3. Bridge returns the best-matching concrete install command or a failure reason (`tool_not_found`, `platform_not_supported`, `architecture_not_supported`, `no_compatible_install_method`).
4. Agent passes the resolved command to `system_install_tool` with `installSource: 'recipe'`.
5. Policy engine gates the install for user approval.
6. User sees "Verified Recipe" badge in the approval UI, confirming the command came from the curated catalog.

The install decision logic lives in `src/lib/tools/install-decision.ts`.

### Known-Tool vs Unknown-Tool Behavior

| Scenario | Install Source | Approval Badge | Risk Level |
|----------|---------------|----------------|------------|
| Tool found in recipe catalog | `recipe` | Green "Verified Recipe" / "Curated Recipe" | Lower — command from maintained catalog |
| Tool not in catalog (`tool_not_found`) | `custom` | Amber "Custom Install" / "Agent-Proposed Command" | Higher — command proposed by AI agent |

For recipe installs, the approval detail panel shows a "Verified Recipe" indicator explaining the command comes from a curated source. For custom installs, it shows an "Agent-Proposed Command" warning advising careful review.

### Bridge vs Web Responsibility

| Concern | Responsible Layer | Implementation |
|---------|-------------------|----------------|
| Serve recipe catalog | Bridge | `GET /api/v1/system/tools/recipes` |
| Resolve best recipe | Bridge | `POST /api/v1/system/tools/recipes/resolve` |
| Execute install command | Bridge | `POST /api/v1/system/tools/install` |
| Install decision logic | Web | `src/lib/tools/install-decision.ts` |
| Approval UI with source differentiation | Web | `approval-card.tsx`, `approval-detail-panel.tsx` |
| Agent recipe awareness | Web | `core-agent-prompt.ts`, `bridge-explanation.ts` |
| Recipe catalog browsing | Bridge | Bridge desktop UI displays available recipes |

### Why Recipes Are Safer

- Commands come from a maintained, reviewed catalog — not generated by the AI.
- Each recipe defines version strategies (`latest`, `exact_optional`, `exact_required`) appropriate for the tool.
- Each recipe includes a verify step (e.g., `rg --version`) to confirm successful installation.
- The approval UI clearly distinguishes recipe-based installs from custom installs, so users can calibrate their trust level accordingly.

## Policy Rules

Defined in `src/lib/policy/rules/bridge-system-rules.ts`:

| Rule | Actions | Outcome |
|------|---------|---------|
| `system_read_info` | `system.get_os_info`, `system.list_tools`, `system.locate_tools`, `system.list_install_recipes`, `system.resolve_install_recipe` | Auto-allowed when bridge active; denied otherwise |
| `system_install_tool` | `system.install_tool` | **Requires user approval** when bridge active (elevated for custom installs); denied otherwise |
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
| `system.command.permission.prompted` | Permission prompt shown to user |
| `system.command.permission.allowed_once` | User allowed command once |
| `system.command.permission.allowed_and_whitelisted` | User allowed and whitelisted |
| `system.command.permission.rejected` | User rejected command |
| `system.command.whitelist.updated` | Whitelist rule added/removed |
| `bridge.runtime.updated` | Bridge runtime state changed |
| `bridge.job.created` | Bridge job created |
| `bridge.job.updated` | Bridge job status changed |
| `bridge.job.recovering` | Bridge job entering recovery |
| `bridge.job.recovered` | Bridge job recovered |
| `bridge.job.unrecoverable` | Bridge job cannot be recovered |

Events are relayed from the bridge WebSocket to the internal `RuntimeEventBus` via `BridgeEventRelay`.

## UI Components

| Component | File | Purpose |
|-----------|------|---------|
| `BridgeSettingsSection` | `src/components/settings/bridge-settings-section.tsx` | Bridge status, capabilities, port config, actions, command whitelist |
| `BridgeCta` | `src/components/bridge/bridge-cta.tsx` | Agent-triggered bridge CTA banner in chat |
| `ApprovalCard` | `src/components/approvals/approval-card.tsx` | Renders human-readable approval titles for system operations |
| `ApprovalDetailPanel` | `src/components/approvals/approval-detail-panel.tsx` | Shows structured install/execute details |
| `approval-summary.ts` | `src/components/approvals/approval-summary.ts` | Pure functions to parse and format approval summaries |

## OS Detection Fallback

| Source | Method | Detail Level |
|--------|--------|--------------|
| Bridge (`system_info`) | `GET /api/v1/system/info` | Full: platform, arch, version, shell, package managers |
| Browser (fallback) | `navigator.platform` + `navigator.userAgent` | Limited: platform name only |

The capability snapshot exposes `osInfoSource: 'bridge' | 'browser_fallback'` so the agent knows which data quality to expect.
