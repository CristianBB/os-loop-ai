import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  loadSkillUIModule,
  getSkillViewComponent,
  clearSkillUIModuleCache,
  rewriteExternalImports,
} from '../skill-ui-loader';

// Mock URL.createObjectURL and URL.revokeObjectURL for JSDOM
const mockCreateObjectURL = vi.fn().mockReturnValue('blob:mock-url');
const mockRevokeObjectURL = vi.fn();
globalThis.URL.createObjectURL = mockCreateObjectURL;
globalThis.URL.revokeObjectURL = mockRevokeObjectURL;

describe('skill-ui-loader', () => {
  beforeEach(() => {
    clearSkillUIModuleCache();
    vi.clearAllMocks();
  });

  describe('getSkillViewComponent', () => {
    it('returns a function export as a component', () => {
      const TestComponent = () => null;
      const mod = { TestComponent };
      expect(getSkillViewComponent(mod, 'TestComponent')).toBe(TestComponent);
    });

    it('returns null for non-function exports', () => {
      const mod = { notAComponent: 'string-value' };
      expect(getSkillViewComponent(mod, 'notAComponent')).toBeNull();
    });

    it('returns null for missing exports', () => {
      const mod = {};
      expect(getSkillViewComponent(mod, 'Missing')).toBeNull();
    });
  });

  describe('clearSkillUIModuleCache', () => {
    it('does not throw when cache is empty', () => {
      expect(() => clearSkillUIModuleCache()).not.toThrow();
    });
  });

  describe('rewriteExternalImports', () => {
    it('rewrites react import to global reference', () => {
      const input = 'import * as __ext_react from "react";';
      const output = rewriteExternalImports(input);
      expect(output).toBe('const __ext_react = window.__SKILL_EXTERNALS__.react;');
    });

    it('rewrites react/jsx-runtime import', () => {
      const input = 'import * as __ext_react_jsx_runtime from "react/jsx-runtime";';
      const output = rewriteExternalImports(input);
      expect(output).toBe('const __ext_react_jsx_runtime = window.__SKILL_EXTERNALS__["react/jsx-runtime"];');
    });

    it('rewrites react-dom import', () => {
      const input = 'import * as __ext_react_dom from "react-dom";';
      const output = rewriteExternalImports(input);
      expect(output).toBe('const __ext_react_dom = window.__SKILL_EXTERNALS__["react-dom"];');
    });

    it('rewrites multiple external imports in a bundle', () => {
      const input = [
        'import * as __ext_react from "react";',
        'import * as __ext_react_jsx_runtime from "react/jsx-runtime";',
        '',
        'const __externals = {',
        '  "react": __ext_react,',
        '};',
      ].join('\n');

      const output = rewriteExternalImports(input);
      expect(output).toContain('const __ext_react = window.__SKILL_EXTERNALS__.react;');
      expect(output).toContain('const __ext_react_jsx_runtime = window.__SKILL_EXTERNALS__["react/jsx-runtime"];');
      expect(output).toContain('const __externals = {');
    });

    it('preserves non-external code unchanged', () => {
      const input = 'const x = 42;\nexport const Greeting = __entry.Greeting;';
      const output = rewriteExternalImports(input);
      expect(output).toBe(input);
    });

    it('leaves unknown external imports unchanged', () => {
      const input = 'import * as __ext_lodash from "lodash";';
      const output = rewriteExternalImports(input);
      expect(output).toBe(input);
    });

    it('handles single-quoted imports', () => {
      const input = "import * as __ext_react from 'react';";
      const output = rewriteExternalImports(input);
      expect(output).toBe('const __ext_react = window.__SKILL_EXTERNALS__.react;');
    });
  });
});
