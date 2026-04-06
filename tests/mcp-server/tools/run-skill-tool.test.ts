import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createRunSkillTool } from '@/lib/mcp-server/tools/run-skill-tool';
import type { SkillExecutionResult, UUIDv7 } from '@/types';
import {
  makeMcpServerId,
  makeTimestamp,
  resetMcpServerIdCounter,
  makeMockSkillRegistry,
  makeMockSkillRegistration,
} from '../mcp-server-test-helpers';

describe('createRunSkillTool', () => {
  const mockExecuteSkill = vi.fn<[], Promise<SkillExecutionResult>>();

  beforeEach(() => {
    resetMcpServerIdCounter();
    mockExecuteSkill.mockReset();
    mockExecuteSkill.mockResolvedValue({
      executionId: makeMcpServerId(),
      skillId: makeMcpServerId(),
      status: 'completed',
      result: { ok: true },
      error: null,
      totalDuration: 150,
      llmCallCount: 0,
      toolCallCount: 0,
    });
  });

  it('returns tool with correct name', () => {
    const tool = createRunSkillTool({
      skillRegistry: makeMockSkillRegistry(),
      executeSkill: mockExecuteSkill,
      idGen: makeMcpServerId,
      tsGen: makeTimestamp,
    });

    expect(tool.name).toBe('osloop.run_skill');
  });

  it('resolves skill by instance UUID and executes it', async () => {
    const reg = makeMockSkillRegistration({ slug: 'my-skill' });
    const skillRegistry = makeMockSkillRegistry([reg]);

    const tool = createRunSkillTool({
      skillRegistry,
      executeSkill: mockExecuteSkill,
      idGen: makeMcpServerId,
      tsGen: makeTimestamp,
    });

    const result = await tool.handler({ skillId: reg.instance.id, args: { input: 'test' } });

    expect(skillRegistry.resolve).toHaveBeenCalledWith(reg.instance.id);
    expect(mockExecuteSkill).toHaveBeenCalledTimes(1);

    const parsed = JSON.parse(result.content[0].text!);
    expect(parsed.status).toBe('completed');
    expect(parsed.result).toEqual({ ok: true });
  });

  it('returns error when skill not found by UUID', async () => {
    const skillRegistry = makeMockSkillRegistry([]);

    const tool = createRunSkillTool({
      skillRegistry,
      executeSkill: mockExecuteSkill,
      idGen: makeMcpServerId,
      tsGen: makeTimestamp,
    });

    const result = await tool.handler({ skillId: 'nonexistent' });

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('not found');
    expect(result.content[0].text).toContain('UUID');
    expect(mockExecuteSkill).not.toHaveBeenCalled();
  });

  it('does not resolve by slug — only UUID works', async () => {
    const reg = makeMockSkillRegistration({ slug: 'my-skill' });
    const skillRegistry = makeMockSkillRegistry([reg]);

    const tool = createRunSkillTool({
      skillRegistry,
      executeSkill: mockExecuteSkill,
      idGen: makeMcpServerId,
      tsGen: makeTimestamp,
    });

    // Passing slug instead of UUID should fail
    const result = await tool.handler({ skillId: 'my-skill' });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('not found');
  });

  it('passes args and timeout to execution definition', async () => {
    const reg = makeMockSkillRegistration({ slug: 'calc' });
    const skillRegistry = makeMockSkillRegistry([reg]);

    const tool = createRunSkillTool({
      skillRegistry,
      executeSkill: mockExecuteSkill,
      idGen: makeMcpServerId,
      tsGen: makeTimestamp,
    });

    await tool.handler({ skillId: reg.instance.id, args: { x: 42 }, timeout: 60000 });

    const [_deps, definition] = mockExecuteSkill.mock.calls[0];
    expect(definition.args).toEqual({ x: 42 });
    expect(definition.timeout).toBe(60000);
  });

  it('uses default timeout when not specified', async () => {
    const reg = makeMockSkillRegistration({ slug: 'calc' });
    const skillRegistry = makeMockSkillRegistry([reg]);

    const tool = createRunSkillTool({
      skillRegistry,
      executeSkill: mockExecuteSkill,
      idGen: makeMcpServerId,
      tsGen: makeTimestamp,
    });

    await tool.handler({ skillId: reg.instance.id });

    const [_deps, definition] = mockExecuteSkill.mock.calls[0];
    expect(definition.timeout).toBe(30000);
  });

  it('handles execution failure gracefully', async () => {
    const reg = makeMockSkillRegistration({ slug: 'fail-skill' });
    const skillRegistry = makeMockSkillRegistry([reg]);

    mockExecuteSkill.mockResolvedValue({
      executionId: makeMcpServerId(),
      skillId: makeMcpServerId(),
      status: 'failed',
      result: null,
      error: 'Module crashed',
      totalDuration: 50,
      llmCallCount: 0,
      toolCallCount: 0,
    });

    const tool = createRunSkillTool({
      skillRegistry,
      executeSkill: mockExecuteSkill,
      idGen: makeMcpServerId,
      tsGen: makeTimestamp,
    });

    const result = await tool.handler({ skillId: reg.instance.id });
    const parsed = JSON.parse(result.content[0].text!);

    expect(parsed.status).toBe('failed');
    expect(parsed.error).toBe('Module crashed');
  });

  it('returns error content when executeSkill throws', async () => {
    const reg = makeMockSkillRegistration({ slug: 'crash-skill' });
    const skillRegistry = makeMockSkillRegistry([reg]);

    mockExecuteSkill.mockRejectedValue(new Error('Unexpected crash'));

    const tool = createRunSkillTool({
      skillRegistry,
      executeSkill: mockExecuteSkill,
      idGen: makeMcpServerId,
      tsGen: makeTimestamp,
    });

    const result = await tool.handler({ skillId: reg.instance.id });

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Unexpected crash');
  });
});
