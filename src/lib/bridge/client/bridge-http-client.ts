/**
 * Bridge HTTP client — typed methods for all bridge API routes.
 */

import {
  BRIDGE_API_BASE,
  BRIDGE_AUTH_HEADER,
  BRIDGE_ROUTES,
  BridgeError,
  resolveRoutePath,
} from '../contracts';
import type {
  BridgeJobListResponse,
  BridgeJobDetail,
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
  BridgeFilesystemTargetListResponse,
  BridgeFilesystemSelectRequest,
  BridgeFilesystemSelectResponse,
  BridgeFilesystemReadRequest,
  BridgeFilesystemReadResponse,
  BridgeFilesystemWriteRequest,
  BridgeFilesystemWriteResponse,
  BridgeSystemInfoResponse,
  BridgeSystemToolListResponse,
  BridgeSystemLocateRequest,
  BridgeSystemLocateResponse,
  BridgeSystemInstallRequest,
  BridgeSystemInstallResponse,
  BridgeSystemExecuteRequest,
  BridgeSystemExecuteResponse,
  BridgeCommandRunListResponse,
  BridgeCommandRunDetail,
  BridgeCommandTerminateResponse,
  BridgeToolRecipeListResponse,
  BridgeToolRecipeResolveRequest,
  BridgeToolRecipeResolveResponse,
  BridgeCommandPermissionListResponse,
  BridgeWhitelistRule,
  BridgeRuntimeResponse,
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

  // Filesystem
  listFilesystemTargets(): Promise<BridgeFilesystemTargetListResponse>;
  selectFilesystem(req: BridgeFilesystemSelectRequest): Promise<BridgeFilesystemSelectResponse>;
  readFilesystem(req: BridgeFilesystemReadRequest): Promise<BridgeFilesystemReadResponse>;
  writeFilesystem(req: BridgeFilesystemWriteRequest): Promise<BridgeFilesystemWriteResponse>;

  // System Info
  getSystemInfo(): Promise<BridgeSystemInfoResponse>;

  // System Tools
  listSystemTools(): Promise<BridgeSystemToolListResponse>;
  locateSystemTools(req: BridgeSystemLocateRequest): Promise<BridgeSystemLocateResponse>;
  installSystemTool(req: BridgeSystemInstallRequest): Promise<BridgeSystemInstallResponse>;

  // Tool Install Recipes
  listToolRecipes(): Promise<BridgeToolRecipeListResponse>;
  resolveToolRecipe(req: BridgeToolRecipeResolveRequest): Promise<BridgeToolRecipeResolveResponse>;

  // System Commands
  executeSystemCommand(req: BridgeSystemExecuteRequest): Promise<BridgeSystemExecuteResponse>;
  listCommandRuns(): Promise<BridgeCommandRunListResponse>;
  getCommandRun(runId: string): Promise<BridgeCommandRunDetail>;
  terminateCommandRun(runId: string): Promise<BridgeCommandTerminateResponse>;

  // Command Permissions
  getCommandPermissions(): Promise<BridgeCommandPermissionListResponse>;
  getCommandPermission(ruleId: string): Promise<BridgeWhitelistRule>;
  deleteCommandPermission(ruleId: string): Promise<{ deleted: true }>;

  // System Jobs
  listJobs(): Promise<BridgeJobListResponse>;
  getJob(jobId: string): Promise<BridgeJobDetail>;

  // Bridge Runtime
  getBridgeRuntime(): Promise<BridgeRuntimeResponse>;
}

// --- Dependencies ---

export interface BridgeHttpClientDeps {
  readonly baseUrl: string;
  readonly getToken: () => string | null;
}

// --- Factory ---

export function createBridgeHttpClient(deps: BridgeHttpClientDeps): BridgeHttpClient {
  function resolveRequestUrl(path: string): string {
    const normalizedBaseUrl = deps.baseUrl.endsWith('/')
      ? deps.baseUrl.slice(0, -1)
      : deps.baseUrl;

    if (
      normalizedBaseUrl.endsWith(BRIDGE_API_BASE)
      && path.startsWith(BRIDGE_API_BASE)
    ) {
      return `${normalizedBaseUrl}${path.slice(BRIDGE_API_BASE.length)}`;
    }

    return `${normalizedBaseUrl}${path}`;
  }

  async function request<T>(
    route: RouteDefinition,
    options?: {
      params?: Record<string, string>;
      body?: unknown;
      authenticated?: boolean;
    },
  ): Promise<T> {
    const path = resolveRoutePath(route, options?.params);
    const url = resolveRequestUrl(path);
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

    // Filesystem
    listFilesystemTargets: () =>
      request<BridgeFilesystemTargetListResponse>(BRIDGE_ROUTES.FILESYSTEM_TARGETS),
    selectFilesystem: (req) =>
      request<BridgeFilesystemSelectResponse>(BRIDGE_ROUTES.FILESYSTEM_SELECT, { body: req }),
    readFilesystem: (req) =>
      request<BridgeFilesystemReadResponse>(BRIDGE_ROUTES.FILESYSTEM_READ, { body: req }),
    writeFilesystem: (req) =>
      request<BridgeFilesystemWriteResponse>(BRIDGE_ROUTES.FILESYSTEM_WRITE, { body: req }),

    // System Info
    getSystemInfo: () =>
      request<BridgeSystemInfoResponse>(BRIDGE_ROUTES.SYSTEM_INFO),

    // System Tools
    listSystemTools: () =>
      request<BridgeSystemToolListResponse>(BRIDGE_ROUTES.SYSTEM_TOOLS_LIST),
    locateSystemTools: (req) =>
      request<BridgeSystemLocateResponse>(BRIDGE_ROUTES.SYSTEM_TOOLS_LOCATE, { body: req }),
    installSystemTool: (req) =>
      request<BridgeSystemInstallResponse>(BRIDGE_ROUTES.SYSTEM_TOOLS_INSTALL, { body: req }),

    // Tool Install Recipes
    listToolRecipes: () =>
      request<BridgeToolRecipeListResponse>(BRIDGE_ROUTES.SYSTEM_TOOLS_RECIPES),
    resolveToolRecipe: (req) =>
      request<BridgeToolRecipeResolveResponse>(BRIDGE_ROUTES.SYSTEM_TOOLS_RECIPES_RESOLVE, { body: req }),

    // System Commands
    executeSystemCommand: (req) =>
      request<BridgeSystemExecuteResponse>(BRIDGE_ROUTES.SYSTEM_COMMANDS_EXECUTE, { body: req }),
    listCommandRuns: () =>
      request<BridgeCommandRunListResponse>(BRIDGE_ROUTES.SYSTEM_COMMANDS_RUNS),
    getCommandRun: (runId) =>
      request<BridgeCommandRunDetail>(BRIDGE_ROUTES.SYSTEM_COMMAND_RUN, { params: { runId } }),
    terminateCommandRun: (runId) =>
      request<BridgeCommandTerminateResponse>(BRIDGE_ROUTES.SYSTEM_COMMAND_TERMINATE, { params: { runId } }),

    // Command Permissions
    getCommandPermissions: () =>
      request<BridgeCommandPermissionListResponse>(BRIDGE_ROUTES.SYSTEM_PERMISSIONS_COMMANDS),
    getCommandPermission: (ruleId) =>
      request<BridgeWhitelistRule>(BRIDGE_ROUTES.SYSTEM_PERMISSIONS_COMMAND, { params: { ruleId } }),
    deleteCommandPermission: (ruleId) =>
      request<{ deleted: true }>(BRIDGE_ROUTES.SYSTEM_PERMISSIONS_COMMAND_DELETE, { params: { ruleId } }),

    // System Jobs
    listJobs: () =>
      request<BridgeJobListResponse>(BRIDGE_ROUTES.SYSTEM_JOBS_LIST),
    getJob: (jobId) =>
      request<BridgeJobDetail>(BRIDGE_ROUTES.SYSTEM_JOB_DETAIL, { params: { jobId } }),

    // Bridge Runtime
    getBridgeRuntime: () =>
      request<BridgeRuntimeResponse>(BRIDGE_ROUTES.BRIDGE_RUNTIME),
  };
}
