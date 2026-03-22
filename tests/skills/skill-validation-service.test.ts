import { describe, it, expect, beforeEach } from 'vitest';
import { validateSkillDraft } from '@/lib/skills/skill-validation-service';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import { makeSkillDraft, makeSkillManifest, resetSkillIdCounter } from './skill-test-helpers';
import { makeStubToolHandler, makeToolManifest, resetToolIdCounter } from '../tools/tools-test-helpers';

describe('validateSkillDraft', () => {
  let toolRegistry: ToolRegistry;

  beforeEach(() => {
    resetSkillIdCounter();
    resetToolIdCounter();
    toolRegistry = createToolRegistry();
  });

  const deps = () => ({ toolRegistry });

  // --- Top-level fields ---

  describe('top-level fields', () => {
    it('fails with empty name', () => {
      const draft = makeSkillDraft({ name: '' });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('name'))).toBe(true);
    });

    it('fails with invalid semver version', () => {
      const draft = makeSkillDraft({ version: 'abc' });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('version'))).toBe(true);
    });

    it('fails with empty description', () => {
      const draft = makeSkillDraft({ description: '' });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('description'))).toBe(true);
    });

    it('passes with all valid fields', () => {
      const draft = makeSkillDraft();
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });
  });

  // --- Manifest validation ---

  describe('manifest validation', () => {
    it('fails when capabilities is empty', () => {
      const draft = makeSkillDraft({ manifest: makeSkillManifest({ capabilities: [] }) });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('capabilities'))).toBe(true);
    });

    it('fails when inputSchema missing type object', () => {
      const draft = makeSkillDraft({ manifest: makeSkillManifest({ inputSchema: { type: 'string' } }) });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('inputSchema'))).toBe(true);
    });

    it('fails when outputSchema missing type object', () => {
      const draft = makeSkillDraft({ manifest: makeSkillManifest({ outputSchema: {} }) });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('outputSchema'))).toBe(true);
    });

    it('passes with complete manifest', () => {
      const draft = makeSkillDraft();
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(true);
    });

    it('passes when manifest is partial but has required fields', () => {
      const draft = makeSkillDraft({
        manifest: {
          capabilities: ['test'],
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
        },
      });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(true);
    });
  });

  // --- Step validation ---

  describe('step validation', () => {
    it('fails ToolCallStep with empty toolId', () => {
      const draft = makeSkillDraft({
        steps: [{ type: 'tool_call', toolId: '', args: {} }],
      });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('toolId'))).toBe(true);
    });

    it('fails LlmCallStep with empty prompt', () => {
      const draft = makeSkillDraft({
        steps: [{ type: 'llm_call', prompt: '', model: null, temperature: null }],
      });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('prompt'))).toBe(true);
    });

    it('fails ConditionStep with empty expression', () => {
      const draft = makeSkillDraft({
        steps: [{
          type: 'condition',
          expression: '',
          ifTrue: [{ type: 'return', value: 'yes' }],
          ifFalse: [{ type: 'return', value: 'no' }],
        }],
      });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('expression'))).toBe(true);
    });

    it('fails LoopStep with empty body', () => {
      const draft = makeSkillDraft({
        steps: [{ type: 'loop', collection: '$items', itemVar: '$item', body: [], maxIterations: 10 }],
      });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('body'))).toBe(true);
    });

    it('fails LoopStep with empty collection', () => {
      const draft = makeSkillDraft({
        steps: [{
          type: 'loop',
          collection: '',
          itemVar: '$item',
          body: [{ type: 'return', value: 'x' }],
          maxIterations: 10,
        }],
      });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('collection'))).toBe(true);
    });

    it('fails InvokeSkillStep with empty skillId', () => {
      const draft = makeSkillDraft({
        steps: [{ type: 'invoke_skill', skillId: '', args: {} }],
      });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('skillId'))).toBe(true);
    });

    it('passes ReturnStep always', () => {
      const draft = makeSkillDraft({ steps: [{ type: 'return', value: null }] });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(true);
    });

    it('validates nested steps in ConditionStep recursively', () => {
      const draft = makeSkillDraft({
        steps: [{
          type: 'condition',
          expression: '$var',
          ifTrue: [{ type: 'tool_call', toolId: '', args: {} }],
          ifFalse: [{ type: 'return', value: 'no' }],
        }],
      });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('toolId'))).toBe(true);
    });

    it('validates nested steps in LoopStep recursively', () => {
      const draft = makeSkillDraft({
        steps: [{
          type: 'loop',
          collection: '$items',
          itemVar: '$item',
          body: [{ type: 'llm_call', prompt: '', model: null, temperature: null }],
          maxIterations: 10,
        }],
      });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('prompt'))).toBe(true);
    });
  });

  // --- Permission audit ---

  describe('permission audit', () => {
    it('fails network permission with empty scope', () => {
      const draft = makeSkillDraft({
        manifest: makeSkillManifest({
          permissions: [{ type: 'network', scope: '', description: 'Access API' }],
        }),
      });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('scope'))).toBe(true);
    });

    it('passes network permission with URL pattern scope', () => {
      const draft = makeSkillDraft({
        manifest: makeSkillManifest({
          permissions: [{ type: 'network', scope: 'https://api.example.com/*', description: 'API' }],
        }),
      });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(true);
    });
  });

  // --- Binding check ---

  describe('binding check', () => {
    it('fails binding with empty name', () => {
      const draft = makeSkillDraft({
        manifest: makeSkillManifest({
          requiredBindings: [{ name: '', scope: 'api_key', description: 'Key', required: true }],
        }),
      });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('binding') || e.includes('name'))).toBe(true);
    });

    it('fails binding with empty scope', () => {
      const draft = makeSkillDraft({
        manifest: makeSkillManifest({
          requiredBindings: [{ name: 'api_key', scope: '', description: 'Key', required: true }],
        }),
      });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(false);
    });

    it('passes binding with all fields populated', () => {
      const draft = makeSkillDraft({
        manifest: makeSkillManifest({
          requiredBindings: [{ name: 'api_key', scope: 'openai_key', description: 'API key', required: true }],
        }),
      });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(true);
    });
  });

  // --- Tool existence check ---

  describe('tool existence check', () => {
    it('warns when ToolCallStep references unknown tool', () => {
      const draft = makeSkillDraft({
        steps: [{ type: 'tool_call', toolId: 'nonexistent-tool', args: {} }],
      });
      const result = validateSkillDraft(draft, deps());
      expect(result.warnings.some((w) => w.includes('nonexistent-tool'))).toBe(true);
    });

    it('no warning when tool exists in registry', () => {
      const manifest = makeToolManifest({ name: 'known_tool' });
      const handler = makeStubToolHandler(manifest);
      toolRegistry.register(handler);

      const draft = makeSkillDraft({
        steps: [{ type: 'tool_call', toolId: manifest.id, args: {} }],
      });
      const result = validateSkillDraft(draft, deps());
      expect(result.warnings).toHaveLength(0);
    });
  });
});
