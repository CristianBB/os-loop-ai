# OS Loop Bridge Protocol Specification

Version: `osloop.bridge.v1`

The OS Loop Bridge is an optional native desktop companion that provides OS-level capabilities to the browser-based OS Loop AI web app. This document is the canonical protocol reference. All TypeScript contract types in `src/lib/bridge/contracts/` implement this specification exactly.

---

## 1. Discovery

The web app discovers the bridge by probing this ordered port list on localhost:

| Port |
|------|
| 46321 |
| 46322 |
| 46323 |
| 46324 |
| 46325 |
| 46326 |
| 46327 |
| 46328 |
| 46329 |
| 46330 |

Discovery URL format: `http://127.0.0.1:{port}/api/v1/health`

All 10 ports are probed in parallel. The first valid health response wins.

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

## 3. HTTP Routes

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

### Scheduler

| Method | Path |
|--------|------|
| GET | `/api/v1/scheduler/tasks` |
| POST | `/api/v1/scheduler/tasks` |
| GET | `/api/v1/scheduler/tasks/:taskId` |
| PATCH | `/api/v1/scheduler/tasks/:taskId` |
| DELETE | `/api/v1/scheduler/tasks/:taskId` |

### Filesystem

| Method | Path |
|--------|------|
| GET | `/api/v1/filesystem/targets` |
| POST | `/api/v1/filesystem/select` |
| POST | `/api/v1/filesystem/read` |
| POST | `/api/v1/filesystem/write` |

---

## 4. Health Response

```json
{
  "protocolVersion": "osloop.bridge.v1",
  "bridgeVersion": "string",
  "status": "available",
  "instanceId": "string",
  "discoveryPort": 46321,
  "capabilities": ["mcp_proxy", "filesystem", "awake", "scheduler", "health", "version"],
  "os": {
    "platform": "macos | windows | linux",
    "arch": "string"
  }
}
```

---

## 5. Handshake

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
  "discoveryPort": 46321,
  "session": {
    "token": "string",
    "expiresAt": "ISO-8601 string",
    "wsUrl": "ws://127.0.0.1:46321/ws/v1/events?sessionToken=...",
    "httpBaseUrl": "http://127.0.0.1:46321/api/v1"
  },
  "capabilities": ["mcp_proxy", "filesystem", "awake", "scheduler", "health", "version"],
  "os": {
    "platform": "macos | windows | linux",
    "arch": "string"
  }
}
```

---

## 6. Session Refresh

POST `/api/v1/session/refresh` — same request/response shapes as handshake.

---

## 7. WebSocket Events

URL: `ws://127.0.0.1:{port}/ws/v1/events?sessionToken=<token>`

The web app opens the socket. The bridge never initiates arbitrary callbacks.

### Event Envelope

```json
{
  "event": "event.name",
  "timestamp": "ISO-8601 string",
  "data": {}
}
```

### Event Types (16 total)

| Event | Description |
|-------|-------------|
| `bridge.ready` | Bridge WebSocket connection established |
| `bridge.session.expiring` | Session token nearing expiry |
| `bridge.session.expired` | Session token expired |
| `mcp.server.connected` | MCP server connected |
| `mcp.server.disconnected` | MCP server disconnected |
| `mcp.server.error` | MCP server error |
| `mcp.call.progress` | MCP tool call progress |
| `awake.acquired` | Sleep prevention lock acquired |
| `awake.released` | Sleep prevention lock released |
| `scheduler.task.created` | Scheduled task created |
| `scheduler.task.updated` | Scheduled task updated |
| `scheduler.task.deleted` | Scheduled task deleted |
| `scheduler.task.triggered` | Scheduled task triggered |
| `scheduler.task.failed` | Scheduled task failed |
| `filesystem.selection.completed` | File/directory selection completed |
| `filesystem.target.invalidated` | Filesystem target invalidated |

---

## 8. Allowed Origins

**Development**: Any `http://localhost:<port>` or `http://127.0.0.1:<port>`

**Production**: `https://osloop.ai`, `https://www.osloop.ai`

---

## 9. Download Links

| Platform | URL |
|----------|-----|
| macOS | `https://downloads.osloop.ai/bridge/latest/osloop-bridge-macos-universal.dmg` |
| Windows | `https://downloads.osloop.ai/bridge/latest/osloop-bridge-windows-x64.msi` |
| Linux | `https://downloads.osloop.ai/bridge/latest/osloop-bridge-linux-x64.AppImage` |

---

## 10. TypeScript Contract Implementation

All canonical types are in `src/lib/bridge/contracts/`:

| File | Contents |
|------|----------|
| `protocol.ts` | Constants, enums, download URLs, origin validation |
| `health.ts` | `BridgeHealthResponse` |
| `session.ts` | Handshake/refresh request/response types |
| `info.ts` | Bridge info and capabilities response |
| `mcp.ts` | MCP server CRUD and tool call types |
| `awake.ts` | Awake status/acquire/release types |
| `scheduler.ts` | Scheduler task CRUD types |
| `filesystem.ts` | Filesystem target/select/read/write types |
| `events.ts` | WebSocket event type union and payload map |
| `routes.ts` | All HTTP route path constants |
| `errors.ts` | `BridgeError` class and error codes |
| `index.ts` | Barrel export |

---

## 11. Error Codes

The web app uses typed error codes to classify bridge failures. All bridge errors are instances of `BridgeError` with a `code` field.

| Code | Meaning |
|------|---------|
| `CONNECTION_REFUSED` | Network-level failure — bridge unreachable or non-200 response (excluding 401) |
| `HANDSHAKE_FAILED` | Handshake request returned a non-200 status or threw a network error |
| `SESSION_EXPIRED` | Session token expired — bridge returned 401, or refresh failed |
| `UNAUTHORIZED` | Authenticated request rejected — token missing or invalid |
| `BRIDGE_NOT_FOUND` | Discovery completed but no bridge responded on any port |
| `CAPABILITY_UNAVAILABLE` | Requested capability is not in the bridge's `capabilities` array |

---

## 12. Session Lifecycle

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
