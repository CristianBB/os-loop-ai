# OS Loop Bridge Protocol Specification

Version: `osloop.bridge.v1`

The OS Loop Bridge is an optional native desktop companion that provides OS-level capabilities to the browser-based OS Loop AI web app. This document is the canonical protocol reference. All TypeScript contract types in `src/lib/bridge/contracts/` implement this specification exactly.

---

## 1. Discovery

The web app discovers the bridge by checking a **single configured localhost port**.

- Default configured port: `47832`
- Discovery URL format: `http://127.0.0.1:{configuredPort}/api/v1/health`
- The configured port is persisted by the web app and reused for future handshake and reconnect attempts.
- The bridge port is configurable in both the native bridge UI and the web Settings UI.
- There is **no port scanning**, fallback range, or parallel probing behavior.

---

## 2. Custom Protocol

Protocol scheme: `osloop://`

Supported actions:
- `osloop://open`
- `osloop://focus`
- `osloop://ensure-server`
- `osloop://settings`

Optional query params: `nonce`, `requested_action`.

The custom protocol is only for opening/focusing/ensuring the app is active. It is not the main transport.

---

## 3. Web Runtime Management State

The browser runtime persists bridge management state separately from the live transport session:

- `configuredPort`
- `bridgeConfiguredByUser`
- `autoReconnectEnabled`

Behavior:

- The web app only starts automatic reconnect behavior after the user explicitly configures/connects the bridge.
- If `bridgeConfiguredByUser = true` and `autoReconnectEnabled = true`, the runtime may call `osloop://ensure-server` and retry health + handshake on the configured port.
- Manual disconnect is a browser-side detach: it clears the live session and stops auto reconnect immediately.
- After manual disconnect, the runtime stays idle until the user reconnects or reconfigures the bridge again.

---

## 4. HTTP Routes

All routes rooted at `/api/v1`.

### Unauthenticated

| Method | Path |
|--------|------|
| GET | `/api/v1/health` |
| POST | `/api/v1/session/handshake` |
| POST | `/api/v1/session/refresh` |

### Authenticated (require `X-OSLOOP-BRIDGE-TOKEN` header)

| Method | Path |
|--------|------|
| GET | `/api/v1/bridge/info` |
| GET | `/api/v1/capabilities` |

### MCP

| Method | Path |
|--------|------|
| GET | `/api/v1/mcp/servers` |
| POST | `/api/v1/mcp/servers` |
| PATCH | `/api/v1/mcp/servers/:serverId` |
| DELETE | `/api/v1/mcp/servers/:serverId` |
| POST | `/api/v1/mcp/servers/:serverId/connect` |
| POST | `/api/v1/mcp/servers/:serverId/disconnect` |
| GET | `/api/v1/mcp/servers/:serverId/capabilities` |
| POST | `/api/v1/mcp/call` |

### Awake

| Method | Path |
|--------|------|
| GET | `/api/v1/awake/status` |
| POST | `/api/v1/awake/acquire` |
| POST | `/api/v1/awake/release` |

### Filesystem

| Method | Path |
|--------|------|
| GET | `/api/v1/filesystem/targets` |
| POST | `/api/v1/filesystem/select` |
| POST | `/api/v1/filesystem/read` |
| POST | `/api/v1/filesystem/write` |

### System Info

| Method | Path |
|--------|------|
| GET | `/api/v1/system/info` |

### System Tools

| Method | Path |
|--------|------|
| GET | `/api/v1/system/tools` |
| POST | `/api/v1/system/tools/locate` |
| POST | `/api/v1/system/tools/install` |
| GET | `/api/v1/system/tools/recipes` |
| POST | `/api/v1/system/tools/recipes/resolve` |

### System Commands

| Method | Path |
|--------|------|
| POST | `/api/v1/system/commands/execute` |
| GET | `/api/v1/system/commands/runs` |
| GET | `/api/v1/system/commands/runs/:runId` |
| POST | `/api/v1/system/commands/runs/:runId/terminate` |

### Permissions / Whitelist

| Method | Path |
|--------|------|
| GET | `/api/v1/system/permissions/commands` |
| GET | `/api/v1/system/permissions/commands/:ruleId` |
| DELETE | `/api/v1/system/permissions/commands/:ruleId` |
| POST | `/api/v1/system/permissions/prompts/:requestId/resolve` |

### Jobs

| Method | Path |
|--------|------|
| GET | `/api/v1/system/jobs` |
| GET | `/api/v1/system/jobs/:jobId` |

### Bridge Runtime

| Method | Path |
|--------|------|
| GET | `/api/v1/bridge/runtime` |

---

## 5. Health Response

```json
{
  "protocolVersion": "osloop.bridge.v1",
  "bridgeVersion": "string",
  "status": "available",
  "instanceId": "string",
  "discoveryPort": 47832,
  "capabilities": ["mcp_proxy", "filesystem", "awake", "system_info", "system_tools", "tool_install_recipes", "health", "version", "command_permissions", "tray_mode"],
  "os": {
    "platform": "macos | windows | linux",
    "arch": "string"
  }
}
```

---

## 6. Handshake

### Request (POST `/api/v1/session/handshake`)

```json
{
  "nonce": "string",
  "client": {
    "app": "osloop-web",
    "appVersion": "string",
    "origin": "string",
    "userAgent": "string"
  }
}
```

### Response

```json
{
  "protocolVersion": "osloop.bridge.v1",
  "bridgeVersion": "string",
  "instanceId": "string",
  "discoveryPort": 47832,
  "session": {
    "token": "string",
    "expiresAt": "ISO-8601 string",
    "wsUrl": "ws://127.0.0.1:47832/ws/v1/events?sessionToken=...",
    "httpBaseUrl": "http://127.0.0.1:47832/api/v1"
  },
  "capabilities": ["mcp_proxy", "filesystem", "awake", "system_info", "system_tools", "tool_install_recipes", "health", "version", "command_permissions", "tray_mode"],
  "os": {
    "platform": "macos | windows | linux",
    "arch": "string"
  }
}
```

---

## 7. Session Refresh

POST `/api/v1/session/refresh` — same request/response shapes as handshake.

---

## 8. WebSocket Events

URL: `ws://127.0.0.1:{configuredPort}/ws/v1/events?sessionToken=<token>`

The web app opens the socket. The bridge never initiates arbitrary callbacks.

### Event Envelope

```json
{
  "event": "event.name",
  "timestamp": "ISO-8601 string",
  "data": {}
}
```

### Event Types (33 total)

| Event | Payload | Description |
|-------|---------|-------------|
| `bridge.ready` | `{instanceId, protocolVersion}` | Bridge WebSocket connection established |
| `bridge.session.expiring` | `{expiresAt, secondsRemaining}` | Session token nearing expiry |
| `bridge.session.expired` | `{}` | Session token expired |
| `mcp.server.connected` | `{serverId, displayName, toolCount}` | MCP server connected |
| `mcp.server.disconnected` | `{serverId, displayName, reason}` | MCP server disconnected |
| `mcp.server.error` | `{serverId, displayName, error}` | MCP server error |
| `mcp.call.progress` | `{serverId, toolName, progress, message}` | MCP tool call progress |
| `awake.acquired` | `{lockId, mode, reason}` | Sleep prevention lock acquired |
| `awake.released` | `{lockId}` | Sleep prevention lock released |
| `filesystem.selection.completed` | `{targets: [{id, kind, name}]}` | File/directory selection completed |
| `filesystem.target.invalidated` | `{targetId, reason}` | Filesystem target invalidated |
| `system.tool.inventory.updated` | `{runId}` | Tool inventory changed (client should re-fetch) |
| `system.tool.install.started` | `{runId, toolId, displayName}` | Tool install started |
| `system.tool.install.progress` | `{runId, toolId, progress, message}` | Tool install progress (`progress` may be `null`) |
| `system.tool.install.completed` | `{runId, toolId, displayName, version}` | Tool install completed (`version` may be `null`) |
| `system.tool.install.failed` | `{runId, toolId, error}` | Tool install failed |
| `system.command.started` | `{runId, command, args}` | Command execution started |
| `system.command.stdout` | `{runId, chunk}` | Command stdout line |
| `system.command.stderr` | `{runId, chunk}` | Command stderr line |
| `system.command.completed` | `{runId, exitCode}` | Command completed successfully |
| `system.command.failed` | `{runId, error, exitCode}` | Command failed |
| `system.command.terminated` | `{runId}` | Command terminated |
| `system.command.permission.prompted` | `{requestId, command, args, reason}` | Permission prompt shown to user |
| `system.command.permission.allowed_once` | `{requestId, runId}` | User allowed command once |
| `system.command.permission.allowed_and_whitelisted` | `{requestId, runId, ruleId}` | User allowed and whitelisted command |
| `system.command.permission.rejected` | `{requestId, code, message}` | Command rejected |
| `system.command.whitelist.updated` | `{action, ruleId}` | Whitelist rule added or removed |
| `bridge.runtime.updated` | `{trayModeEnabled, commandWhitelistCount}` | Bridge runtime config changed |
| `bridge.job.created` | `{jobId, status}` | New job created (queued or running) |
| `bridge.job.updated` | `{jobId, status}` | Job status changed |
| `bridge.job.recovering` | `{jobId, previousStatus}` | Job entering recovery after bridge restart |
| `bridge.job.recovered` | `{jobId}` | Job successfully recovered |
| `bridge.job.unrecoverable` | `{jobId, reason}` | Job failed recovery — marked as failed |

---

## 9. Allowed Origins

**Development**: Any `http://localhost:<port>` or `http://127.0.0.1:<port>`

**Production**: `https://osloop.ai`, `https://www.osloop.ai`

---

## 10. Download Links

| Platform | URL |
|----------|-----|
| macOS | `https://downloads.osloop.ai/bridge/latest/osloop-bridge-macos-universal.dmg` |
| Windows | `https://downloads.osloop.ai/bridge/latest/osloop-bridge-windows-x64.msi` |
| Linux | `https://downloads.osloop.ai/bridge/latest/osloop-bridge-linux-x64.AppImage` |

---

## 11. TypeScript Contract Implementation

All canonical types are in `src/lib/bridge/contracts/`:

| File | Contents |
|------|----------|
| `protocol.ts` | Constants, enums, download URLs, origin validation |
| `health.ts` | `BridgeHealthResponse` |
| `session.ts` | Handshake/refresh request/response types |
| `info.ts` | Bridge info and capabilities response |
| `mcp.ts` | MCP server CRUD and tool call types |
| `awake.ts` | Awake status/acquire/release types |
| `filesystem.ts` | Filesystem target/select/read/write types |
| `system.ts` | System info, tools, commands, and recipe types |
| `events.ts` | WebSocket event type union and payload map (33 events) |
| `routes.ts` | All HTTP route path constants |
| `errors.ts` | `BridgeError` class and error codes |
| `index.ts` | Barrel export |

---

## 12. Error Codes

The web app uses typed error codes to classify bridge failures. All bridge errors are instances of `BridgeError` with a `code` field.

| Code | Meaning |
|------|---------|
| `CONNECTION_REFUSED` | Network-level failure — bridge unreachable or non-200 response (excluding 401) |
| `HANDSHAKE_FAILED` | Handshake request returned a non-200 status or threw a network error |
| `SESSION_EXPIRED` | Session token expired — bridge returned 401, or refresh failed |
| `UNAUTHORIZED` | Authenticated request rejected — token missing or invalid |
| `BRIDGE_NOT_FOUND` | Discovery completed and no bridge responded on the configured port |
| `CAPABILITY_UNAVAILABLE` | Requested capability is not in the bridge's `capabilities` array |

---

## 13. Session Lifecycle

### Session States

| State | Description |
|-------|-------------|
| `idle` | No session attempted yet or session disposed |
| `handshaking` | Handshake POST in flight |
| `active` | Valid session token, auto-refresh scheduled |
| `refreshing` | Refresh POST in flight |
| `expired` | Token expired (401 on refresh, or TTL elapsed) |
| `error` | Handshake or refresh failed with non-expiry error |

### Auto-Refresh

The web app schedules a token refresh at **80% of the session TTL**. For example, a session expiring in 60 minutes triggers a refresh at the 48-minute mark.

The refresh request uses the same `POST /api/v1/session/refresh` endpoint with the same request/response shapes as the handshake. The current session token is included in the `X-OSLOOP-BRIDGE-TOKEN` header during refresh.

On successful refresh, the new token and expiry replace the old ones and a new refresh timer is scheduled.

On refresh failure:
- **401 response** → state transitions to `expired`
- **Other HTTP errors** → state transitions to `error`
- **Network failure** → state transitions to `error`

### Dispose

Calling `dispose()` cancels any pending refresh timer, clears the session token, and resets the state to `idle`.
