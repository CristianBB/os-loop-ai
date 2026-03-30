import { describe, it, expect, beforeEach } from 'vitest';
import { createLocalMcpServer } from '@/lib/mcp-server/core/local-mcp-server';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { McpServerToolDefinition, McpServerResourceDefinition } from '@/lib/mcp-server/core/mcp-server-types';
import type { RuntimeEvent } from '@/types';
import {
  makeMcpServerId,
  makeTimestamp,
  resetMcpServerIdCounter,
  makeMockTransport,
  makeMockFirewall,
  makeJsonRpcRequest,
  resetRpcIdCounter,
} from '../mcp-server-test-helpers';

function makeTestTool(name = 'osloop.test_tool'): McpServerToolDefinition {
  return {
    name,
    description: 'A test tool',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string' } },
      required: ['query'],
    },
    handler: async (args) => ({
      content: [{ type: 'text', text: JSON.stringify({ echo: args.query }) }],
    }),
  };
}

function makeTestResource(uri = 'test://data'): McpServerResourceDefinition {
  return {
    uri,
    name: 'Test Data',
    description: 'Test resource',
    mimeType: 'application/json',
    handler: async () => ({
      contents: [{ uri, mimeType: 'application/json', text: '{"items":[]}' }],
    }),
  };
}

describe('createLocalMcpServer', () => {
  let transport: ReturnType<typeof makeMockTransport>;
  let eventBus: ReturnType<typeof createRuntimeEventBus>;

  beforeEach(() => {
    resetMcpServerIdCounter();
    resetRpcIdCounter();
    transport = makeMockTransport();
    eventBus = createRuntimeEventBus({ idGen: makeMcpServerId, tsGen: makeTimestamp });
  });

  it('start() binds the transport message handler', () => {
    const server = createLocalMcpServer({
      transport,
      firewall: makeMockFirewall(),
      eventBus,
      idGen: makeMcpServerId,
      tsGen: makeTimestamp,
    });

    server.start();

    // Sending a message should produce a response (even if unknown method)
    transport.simulateMessage(makeJsonRpcRequest('initialize'));
    expect(transport.sentMessages).toHaveLength(1);
  });

  it('stop() closes the transport', () => {
    const server = createLocalMcpServer({
      transport,
      firewall: makeMockFirewall(),
      eventBus,
      idGen: makeMcpServerId,
      tsGen: makeTimestamp,
    });

    server.start();
    server.stop();

    // After stop, messages should not produce responses
    transport.simulateMessage(makeJsonRpcRequest('tools/list'));
    expect(transport.sentMessages).toHaveLength(0);
  });

  it('initialize returns server capabilities', () => {
    const server = createLocalMcpServer({
      transport,
      firewall: makeMockFirewall(),
      eventBus,
      idGen: makeMcpServerId,
      tsGen: makeTimestamp,
    });

    server.start();
    transport.simulateMessage(makeJsonRpcRequest('initialize'));

    expect(transport.sentMessages).toHaveLength(1);
    const response = transport.sentMessages[0];
    expect(response.result).toBeDefined();

    const result = response.result as { capabilities: Record<string, unknown> };
    expect(result.capabilities).toHaveProperty('tools');
    expect(result.capabilities).toHaveProperty('resources');
  });

  it('tools/list returns registered tools filtered by firewall', () => {
    const firewall = makeMockFirewall({
      toolDecisions: new Map([
        ['osloop.allowed', { allowed: true, reason: '' }],
        ['osloop.blocked', { allowed: false, reason: 'blocked' }],
      ]),
    });

    const server = createLocalMcpServer({
      transport,
      firewall,
      eventBus,
      idGen: makeMcpServerId,
      tsGen: makeTimestamp,
    });

    server.registerTool(makeTestTool('osloop.allowed'));
    server.registerTool(makeTestTool('osloop.blocked'));
    server.start();

    transport.simulateMessage(makeJsonRpcRequest('tools/list'));

    const response = transport.sentMessages[0];
    const result = response.result as { tools: Array<{ name: string }> };
    expect(result.tools).toHaveLength(1);
    expect(result.tools[0].name).toBe('osloop.allowed');
  });

  it('tools/call executes a tool handler and returns result', async () => {
    const server = createLocalMcpServer({
      transport,
      firewall: makeMockFirewall(),
      eventBus,
      idGen: makeMcpServerId,
      tsGen: makeTimestamp,
    });

    server.registerTool(makeTestTool('osloop.echo'));
    server.start();

    transport.simulateMessage(makeJsonRpcRequest('tools/call', {
      name: 'osloop.echo',
      arguments: { query: 'hello' },
    }));

    // Tool handlers are async, need to wait
    await new Promise((r) => setTimeout(r, 10));

    expect(transport.sentMessages).toHaveLength(1);
    const response = transport.sentMessages[0];
    expect(response.result).toBeDefined();

    const result = response.result as { content: Array<{ type: string; text: string }> };
    expect(result.content[0].text).toBe(JSON.stringify({ echo: 'hello' }));
  });

  it('tools/call returns error when firewall denies access', async () => {
    const firewall = makeMockFirewall({
      toolDecisions: new Map([
        ['osloop.blocked', { allowed: false, reason: 'Not permitted' }],
      ]),
    });

    const server = createLocalMcpServer({
      transport,
      firewall,
      eventBus,
      idGen: makeMcpServerId,
      tsGen: makeTimestamp,
    });

    server.registerTool(makeTestTool('osloop.blocked'));
    server.start();

    transport.simulateMessage(makeJsonRpcRequest('tools/call', {
      name: 'osloop.blocked',
      arguments: {},
    }));

    await new Promise((r) => setTimeout(r, 10));

    expect(transport.sentMessages).toHaveLength(1);
    const response = transport.sentMessages[0];
    expect(response.error).toBeDefined();
    expect(response.error!.code).toBe(-32600);
    expect(response.error!.message).toContain('Not permitted');
  });

  it('tools/call returns error for non-existent tool', async () => {
    const server = createLocalMcpServer({
      transport,
      firewall: makeMockFirewall(),
      eventBus,
      idGen: makeMcpServerId,
      tsGen: makeTimestamp,
    });

    server.start();

    transport.simulateMessage(makeJsonRpcRequest('tools/call', {
      name: 'osloop.nonexistent',
      arguments: {},
    }));

    await new Promise((r) => setTimeout(r, 10));

    const response = transport.sentMessages[0];
    expect(response.error).toBeDefined();
    expect(response.error!.message).toContain('not found');
  });

  it('resources/list returns registered resources filtered by firewall', () => {
    const firewall = makeMockFirewall({
      resourceDecisions: new Map([
        ['memory://recent', { allowed: true, reason: '' }],
        ['vault://secrets', { allowed: false, reason: 'sensitive' }],
      ]),
    });

    const server = createLocalMcpServer({
      transport,
      firewall,
      eventBus,
      idGen: makeMcpServerId,
      tsGen: makeTimestamp,
    });

    server.registerResource(makeTestResource('memory://recent'));
    server.registerResource(makeTestResource('vault://secrets'));
    server.start();

    transport.simulateMessage(makeJsonRpcRequest('resources/list'));

    const response = transport.sentMessages[0];
    const result = response.result as { resources: Array<{ uri: string }> };
    expect(result.resources).toHaveLength(1);
    expect(result.resources[0].uri).toBe('memory://recent');
  });

  it('resources/read returns resource content', async () => {
    const server = createLocalMcpServer({
      transport,
      firewall: makeMockFirewall(),
      eventBus,
      idGen: makeMcpServerId,
      tsGen: makeTimestamp,
    });

    server.registerResource(makeTestResource('test://data'));
    server.start();

    transport.simulateMessage(makeJsonRpcRequest('resources/read', { uri: 'test://data' }));

    await new Promise((r) => setTimeout(r, 10));

    const response = transport.sentMessages[0];
    expect(response.result).toBeDefined();

    const result = response.result as { contents: Array<{ uri: string; text: string }> };
    expect(result.contents[0].uri).toBe('test://data');
    expect(result.contents[0].text).toBe('{"items":[]}');
  });

  it('resources/read returns error when firewall denies', async () => {
    const firewall = makeMockFirewall({
      resourceDecisions: new Map([
        ['vault://secrets', { allowed: false, reason: 'Sensitive resource' }],
      ]),
    });

    const server = createLocalMcpServer({
      transport,
      firewall,
      eventBus,
      idGen: makeMcpServerId,
      tsGen: makeTimestamp,
    });

    server.registerResource(makeTestResource('vault://secrets'));
    server.start();

    transport.simulateMessage(makeJsonRpcRequest('resources/read', { uri: 'vault://secrets' }));

    await new Promise((r) => setTimeout(r, 10));

    const response = transport.sentMessages[0];
    expect(response.error).toBeDefined();
    expect(response.error!.message).toContain('Sensitive resource');
  });

  it('returns JSON-RPC error for unknown methods', () => {
    const server = createLocalMcpServer({
      transport,
      firewall: makeMockFirewall(),
      eventBus,
      idGen: makeMcpServerId,
      tsGen: makeTimestamp,
    });

    server.start();
    transport.simulateMessage(makeJsonRpcRequest('unknown/method'));

    const response = transport.sentMessages[0];
    expect(response.error).toBeDefined();
    expect(response.error!.code).toBe(-32601);
  });

  it('emits mcp-server.tool.called event on successful tool call', async () => {
    const events: RuntimeEvent[] = [];
    eventBus.subscribe('mcp-server.tool.called', (e) => events.push(e));

    const server = createLocalMcpServer({
      transport,
      firewall: makeMockFirewall(),
      eventBus,
      idGen: makeMcpServerId,
      tsGen: makeTimestamp,
    });

    server.registerTool(makeTestTool('osloop.echo'));
    server.start();

    transport.simulateMessage(makeJsonRpcRequest('tools/call', {
      name: 'osloop.echo',
      arguments: { query: 'test' },
    }));

    await new Promise((r) => setTimeout(r, 10));

    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('mcp-server.tool.called');
  });

  it('emits mcp-server.tool.denied event on firewall denial', async () => {
    const events: RuntimeEvent[] = [];
    eventBus.subscribe('mcp-server.tool.denied', (e) => events.push(e));

    const firewall = makeMockFirewall({
      toolDecisions: new Map([
        ['osloop.blocked', { allowed: false, reason: 'Blocked' }],
      ]),
    });

    const server = createLocalMcpServer({
      transport,
      firewall,
      eventBus,
      idGen: makeMcpServerId,
      tsGen: makeTimestamp,
    });

    server.registerTool(makeTestTool('osloop.blocked'));
    server.start();

    transport.simulateMessage(makeJsonRpcRequest('tools/call', {
      name: 'osloop.blocked',
      arguments: {},
    }));

    await new Promise((r) => setTimeout(r, 10));

    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('mcp-server.tool.denied');
  });
});
