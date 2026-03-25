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

  // --- Module source validation ---

  describe('module source validation', () => {
    it('fails with empty moduleSource', () => {
      const draft = makeSkillDraft({
        moduleSource: '',
      });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('moduleSource'))).toBe(true);
    });

    it('warns when moduleSource has no execute function', () => {
      const draft = makeSkillDraft({
        moduleSource: 'export function run() { return 1; }',
      });
      const result = validateSkillDraft(draft, deps());
      expect(result.warnings.some((w) => w.includes('execute'))).toBe(true);
    });

    it('passes when moduleSource contains execute function', () => {
      const draft = makeSkillDraft({
        moduleSource: 'export async function execute(args, host) { return { result: "ok" }; }',
      });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(true);
    });
  });

  // --- Permission audit ---

  describe('permission audit', () => {
    it('fails network permission with empty scope', () => {
      const draft = makeSkillDraft({
        manifest: makeSkillManifest({
          permissions: [{ kind: 'network', scope: '', description: 'Access API' }],
        }),
      });
      const result = validateSkillDraft(draft, deps());
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('scope'))).toBe(true);
    });

    it('passes network permission with URL pattern scope', () => {
      const draft = makeSkillDraft({
        manifest: makeSkillManifest({
          permissions: [{ kind: 'network', scope: 'https://api.example.com/*', description: 'API' }],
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
    it('warns when requiredTools references unknown tool', () => {
      const draft = makeSkillDraft({
        requiredTools: ['nonexistent-tool'],
      });
      const result = validateSkillDraft(draft, deps());
      expect(result.warnings.some((w) => w.includes('nonexistent-tool'))).toBe(true);
    });

    it('no warning when tool exists in registry', () => {
      const manifest = makeToolManifest({ name: 'known_tool' });
      const handler = makeStubToolHandler(manifest);
      toolRegistry.register(handler);

      const draft = makeSkillDraft({
        requiredTools: [manifest.id],
      });
      const result = validateSkillDraft(draft, deps());
      expect(result.warnings).toHaveLength(0);
    });
  });
});
