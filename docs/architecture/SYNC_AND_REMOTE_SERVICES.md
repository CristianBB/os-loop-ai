# OS Loop AI — Sync and Remote Services

> Defines the optional remote layer, sync model, and local-only guarantees.

---

## Baseline Independence (Locked)

- The complete agent runtime operates **without any remote services**.
- **Signed-out local-only mode is the default experience.** No account creation required. No network requests made.
- All core features work offline and without a server: conversations, memory, skills (local/builtin/generated), vault, agent documents, streaming UI, and the full runtime loop.
- No remote service failure can degrade or break the local experience.
- Remote features activate only when the user **explicitly** creates an account and enables sync.

---

## Next.js API Routes

Optional server-side routes for signed-in users who have enabled remote features. All routes live under `src/app/api/`.

| Route | Responsibility |
|---|---|
| `api/auth/[...nextauth]` | Authentication via NextAuth.js. Supports OAuth providers (Google, GitHub). Issues session tokens. |
| `api/sync` | Bidirectional sync of conversations, messages, memories, agent documents, and skill metadata between the browser and the server. |
| `api/marketplace` | Marketplace operations: search, detail view, install metadata, version checks, publication, and rating submission. |
| `api/account` | User account management: profile, device registration, device coordination, account deletion. |

### Route Behavior

- All API routes return structured JSON responses with consistent error shapes.
- All routes require authentication (NextAuth.js session token) except marketplace search (public).
- Rate limiting is applied at the API route level.
- All routes are stateless — session state comes from the auth token, not server memory.

---

## Supabase Integration

Supabase provides the backend infrastructure for optional remote features. It is **never** initialized or contacted in local-only mode.

### What Supabase Provides

| Feature | Usage |
|---|---|
| **PostgreSQL database** | Server-side storage for synced data, marketplace catalog, user accounts. |
| **Authentication** | OAuth provider integration (delegated through NextAuth.js for flexibility). |
| **Real-time subscriptions** | Push notifications for sync conflicts, marketplace updates, and cross-device events. |
| **Storage** | Asset storage for marketplace skill packages and user avatars. |

### Access Pattern

- **All Supabase interactions go through Next.js API routes.** The browser client never connects directly to Supabase.
- The Supabase client is initialized server-side in API route handlers only.
- No Supabase environment variables are required in the browser bundle.

### Schema Mirroring

Server-side tables mirror the local IndexedDB schema with additional sync metadata columns:

| Column | Type | Purpose |
|---|---|---|
| `syncVersion` | `integer` | Monotonically increasing version for conflict detection. |
| `deviceId` | `string` | Identifier of the device that last modified this record. |
| `lastSyncedAt` | `timestamp` | When this record was last synced. |
| `deletedAt` | `timestamp \| null` | Soft delete timestamp for tombstone-based sync. |

---

## Sync Model

### Algorithm

1. **Pull**: Client sends its last known sync version. Server returns all records modified since that version.
2. **Merge locally**: Client applies remote changes to IndexedDB, using conflict resolution rules.
3. **Push**: Client sends locally modified records (since last sync) to the server.
4. **Server merge**: Server applies client changes, increments sync version, and returns the final state.

### Conflict Resolution

- **Default strategy**: Last-write-wins based on `updatedAt` timestamp.
- **Device awareness**: Each record carries a `deviceId`. If the same record was modified on two devices between syncs, the most recent `updatedAt` wins.
- **Tombstones**: Deleted records are synced as tombstones (`deletedAt` set). The deletion propagates to all devices.

### Sync Granularity

Sync operates per-entity. Each entity type is synced independently:

| Entity | Synced? | Notes |
|---|---|---|
| Conversations | Yes | Session metadata and messages. |
| Memories | Yes | Except `sensitivity: 'restricted'` entries. |
| Agent documents | Yes | All 8 document types. |
| Skill metadata | Yes | Manifest, state, config. Skill code for marketplace skills is re-fetched. |
| Vault secrets | **No** | Never synced. Device-local only. |
| Vault bindings | **No** | Never synced. Device-local only. |
| Settings | Yes | AgentSettings (provider config, preferences). |

### Sync Triggers

- Manual: User taps "Sync Now".
- Automatic: On app launch (if sync is enabled), and periodically (configurable interval, default 5 minutes).
- Real-time: Supabase real-time subscription pushes change notifications. Client fetches full changes on notification.

---

## Local-Only Guarantees (Locked)

1. **No analytics or telemetry** in local-only mode. Zero network requests for tracking purposes.
2. **No network requests** unless the user explicitly enables sync or marketplace features.
3. **No Supabase client initialization** in local-only mode. The Supabase SDK is not loaded in the browser bundle.
4. **No feature degradation** in local-only mode. Every feature that works with sync enabled also works without it (except sync itself and server-side marketplace operations).
5. **Local-only mode is the default.** The app starts in this mode. Enabling remote features requires explicit user action (account creation + sync toggle).
6. **Marketplace graceful degradation**: If marketplace is unavailable (local-only or network error), marketplace search returns empty results. The resolution policy falls through to local skill generation.
