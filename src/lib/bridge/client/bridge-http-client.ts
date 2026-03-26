/**
 * Bridge HTTP client — typed methods for all bridge API routes.
 */

import {
  BRIDGE_AUTH_HEADER,
  BRIDGE_ROUTES,
  BridgeError,
  resolveRoutePath,
} from '../contracts';
import type {
  BridgeHealthResponse,
  BridgeInfoResponse,
  BridgeCapabilitiesResponse,
  BridgeMcpServerListResponse,
  BridgeMcpServerCreateRequest,
  BridgeMcpServer,
  BridgeMcpServerUpdateRequest,
  BridgeMcpServerCapabilitiesResponse,
  BridgeMcpCallRequest,
  BridgeMcpCallResponse,
  BridgeAwakeStatusResponse,
  BridgeAwakeAcquireRequest,
  BridgeAwakeAcquireResponse,
  BridgeAwakeReleaseRequest,
  BridgeAwakeReleaseResponse,
  BridgeSchedulerTaskListResponse,
  BridgeSchedulerTaskCreateRequest,
  BridgeSchedulerTask,
  BridgeSchedulerTaskUpdateRequest,
  BridgeFilesystemTargetListResponse,
  BridgeFilesystemSelectRequest,
  BridgeFilesystemSelectResponse,
  BridgeFilesystemReadRequest,
  BridgeFilesystemReadResponse,
  BridgeFilesystemWriteRequest,
  BridgeFilesystemWriteResponse,
  RouteDefinition,
} from '../contracts';

// --- Interface ---

export interface BridgeHttpClient {
  // Unauthenticated
  getHealth(): Promise<BridgeHealthResponse>;

  // Authenticated
  getInfo(): Promise<BridgeInfoResponse>;
  getCapabilities(): Promise<BridgeCapabilitiesResponse>;

  // MCP
  listMcpServers(): Promise<BridgeMcpServerListResponse>;
  createMcpServer(req: BridgeMcpServerCreateRequest): Promise<BridgeMcpServer>;
  updateMcpServer(serverId: string, req: BridgeMcpServerUpdateRequest): Promise<BridgeMcpServer>;
  deleteMcpServer(serverId: string): Promise<void>;
  connectMcpServer(serverId: string): Promise<void>;
  disconnectMcpServer(serverId: string): Promise<void>;
  getMcpServerCapabilities(serverId: string): Promise<BridgeMcpServerCapabilitiesResponse>;
  callMcpTool(req: BridgeMcpCallRequest): Promise<BridgeMcpCallResponse>;

  // Awake
  getAwakeStatus(): Promise<BridgeAwakeStatusResponse>;
  acquireAwake(req: BridgeAwakeAcquireRequest): Promise<BridgeAwakeAcquireResponse>;
  releaseAwake(req: BridgeAwakeReleaseRequest): Promise<BridgeAwakeReleaseResponse>;

  // Scheduler
  listSchedulerTasks(): Promise<BridgeSchedulerTaskListResponse>;
  createSchedulerTask(req: BridgeSchedulerTaskCreateRequest): Promise<BridgeSchedulerTask>;
  getSchedulerTask(taskId: string): Promise<BridgeSchedulerTask>;
  updateSchedulerTask(taskId: string, req: BridgeSchedulerTaskUpdateRequest): Promise<BridgeSchedulerTask>;
  deleteSchedulerTask(taskId: string): Promise<void>;

  // Filesystem
  listFilesystemTargets(): Promise<BridgeFilesystemTargetListResponse>;
  selectFilesystem(req: BridgeFilesystemSelectRequest): Promise<BridgeFilesystemSelectResponse>;
  readFilesystem(req: BridgeFilesystemReadRequest): Promise<BridgeFilesystemReadResponse>;
  writeFilesystem(req: BridgeFilesystemWriteRequest): Promise<BridgeFilesystemWriteResponse>;
}

// --- Dependencies ---

export interface BridgeHttpClientDeps {
  readonly baseUrl: string;
  readonly getToken: () => string | null;
}

// --- Factory ---

export function createBridgeHttpClient(deps: BridgeHttpClientDeps): BridgeHttpClient {
  async function request<T>(
    route: RouteDefinition,
    options?: {
      params?: Record<string, string>;
      body?: unknown;
      authenticated?: boolean;
    },
  ): Promise<T> {
    const path = resolveRoutePath(route, options?.params);
    const url = `${deps.baseUrl}${path}`;
    const authenticated = options?.authenticated ?? true;

    const headers: Record<string, string> = {
      Accept: 'application/json',
    };

    if (authenticated) {
      const token = deps.getToken();
      if (token) {
        headers[BRIDGE_AUTH_HEADER] = token;
      }
    }

    if (options?.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    let response: Response;
    try {
      response = await fetch(url, {
        method: route.method,
        headers,
        body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
      });
    } catch (error) {
      throw new BridgeError(
        'CONNECTION_REFUSED',
        error instanceof Error ? error.message : 'Network error',
      );
    }

    if (response.status === 401) {
      throw new BridgeError('SESSION_EXPIRED', 'Session expired', 401);
    }

    if (!response.ok) {
      throw new BridgeError(
        'CONNECTION_REFUSED',
        `HTTP ${response.status}: ${response.statusText}`,
        response.status,
      );
    }

    // 204 No Content
    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  }

  return {
    // Unauthenticated
    getHealth: () =>
      request<BridgeHealthResponse>(BRIDGE_ROUTES.HEALTH, { authenticated: false }),

    // Authenticated
    getInfo: () =>
      request<BridgeInfoResponse>(BRIDGE_ROUTES.BRIDGE_INFO),
    getCapabilities: () =>
      request<BridgeCapabilitiesResponse>(BRIDGE_ROUTES.CAPABILITIES),

    // MCP
    listMcpServers: () =>
      request<BridgeMcpServerListResponse>(BRIDGE_ROUTES.MCP_SERVERS_LIST),
    createMcpServer: (req) =>
      request<BridgeMcpServer>(BRIDGE_ROUTES.MCP_SERVERS_CREATE, { body: req }),
    updateMcpServer: (serverId, req) =>
      request<BridgeMcpServer>(BRIDGE_ROUTES.MCP_SERVER_UPDATE, {
        params: { serverId },
        body: req,
      }),
    deleteMcpServer: (serverId) =>
      request<void>(BRIDGE_ROUTES.MCP_SERVER_DELETE, { params: { serverId } }),
    connectMcpServer: (serverId) =>
      request<void>(BRIDGE_ROUTES.MCP_SERVER_CONNECT, { params: { serverId } }),
    disconnectMcpServer: (serverId) =>
      request<void>(BRIDGE_ROUTES.MCP_SERVER_DISCONNECT, { params: { serverId } }),
    getMcpServerCapabilities: (serverId) =>
      request<BridgeMcpServerCapabilitiesResponse>(BRIDGE_ROUTES.MCP_SERVER_CAPABILITIES, {
        params: { serverId },
      }),
    callMcpTool: (req) =>
      request<BridgeMcpCallResponse>(BRIDGE_ROUTES.MCP_CALL, { body: req }),

    // Awake
    getAwakeStatus: () =>
      request<BridgeAwakeStatusResponse>(BRIDGE_ROUTES.AWAKE_STATUS),
    acquireAwake: (req) =>
      request<BridgeAwakeAcquireResponse>(BRIDGE_ROUTES.AWAKE_ACQUIRE, { body: req }),
    releaseAwake: (req) =>
      request<BridgeAwakeReleaseResponse>(BRIDGE_ROUTES.AWAKE_RELEASE, { body: req }),

    // Scheduler
    listSchedulerTasks: () =>
      request<BridgeSchedulerTaskListResponse>(BRIDGE_ROUTES.SCHEDULER_TASKS_LIST),
    createSchedulerTask: (req) =>
      request<BridgeSchedulerTask>(BRIDGE_ROUTES.SCHEDULER_TASKS_CREATE, { body: req }),
    getSchedulerTask: (taskId) =>
      request<BridgeSchedulerTask>(BRIDGE_ROUTES.SCHEDULER_TASK_GET, { params: { taskId } }),
    updateSchedulerTask: (taskId, req) =>
      request<BridgeSchedulerTask>(BRIDGE_ROUTES.SCHEDULER_TASK_UPDATE, {
        params: { taskId },
        body: req,
      }),
    deleteSchedulerTask: (taskId) =>
      request<void>(BRIDGE_ROUTES.SCHEDULER_TASK_DELETE, { params: { taskId } }),

    // Filesystem
    listFilesystemTargets: () =>
      request<BridgeFilesystemTargetListResponse>(BRIDGE_ROUTES.FILESYSTEM_TARGETS),
    selectFilesystem: (req) =>
      request<BridgeFilesystemSelectResponse>(BRIDGE_ROUTES.FILESYSTEM_SELECT, { body: req }),
    readFilesystem: (req) =>
      request<BridgeFilesystemReadResponse>(BRIDGE_ROUTES.FILESYSTEM_READ, { body: req }),
    writeFilesystem: (req) =>
      request<BridgeFilesystemWriteResponse>(BRIDGE_ROUTES.FILESYSTEM_WRITE, { body: req }),
  };
}
