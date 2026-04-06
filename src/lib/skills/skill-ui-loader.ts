import type { ComponentType } from 'react';
import type { SkillViewProps } from '@/types/skill-ui-context';

export type SkillUIComponent = ComponentType<SkillViewProps>;

export interface SkillUIModule {
  [exportName: string]: SkillUIComponent | unknown;
}

const moduleCache = new Map<string, SkillUIModule>();

/**
 * Maps bare module specifiers to the global variable that provides the module.
 * When a bundled skill UI module uses `import * as X from "react"`, we rewrite
 * it to pull from the global scope instead — Blob URLs cannot resolve bare specifiers.
 */
const EXTERNAL_GLOBALS: Record<string, string> = {
  react: 'window.__SKILL_EXTERNALS__.react',
  'react-dom': 'window.__SKILL_EXTERNALS__["react-dom"]',
  'react/jsx-runtime': 'window.__SKILL_EXTERNALS__["react/jsx-runtime"]',
  'react/jsx-dev-runtime': 'window.__SKILL_EXTERNALS__["react/jsx-dev-runtime"]',
  'react-dom/client': 'window.__SKILL_EXTERNALS__["react-dom/client"]',
  'react-markdown': 'window.__SKILL_EXTERNALS__["react-markdown"]',
  'remark-gfm': 'window.__SKILL_EXTERNALS__["remark-gfm"]',
};

/**
 * Ensures that React/ReactDOM are available on the global scope
 * so that skill UI modules loaded via Blob URL can access them.
 */
let shimInstalled = false;

async function ensureGlobalShim(): Promise<void> {
  if (shimInstalled) return;

  const [React, ReactDOM, jsxRuntime, reactMarkdown, remarkGfm] = await Promise.all([
    import('react'),
    import('react-dom'),
    import('react/jsx-runtime'),
    import('react-markdown'),
    import('remark-gfm'),
  ]);

  const externals: Record<string, unknown> = {
    react: React,
    'react-dom': ReactDOM,
    'react/jsx-runtime': jsxRuntime,
    'react/jsx-dev-runtime': jsxRuntime,
    'react-dom/client': ReactDOM,
    'react-markdown': reactMarkdown,
    'remark-gfm': remarkGfm,
  };

  (window as any).__SKILL_EXTERNALS__ = externals;
  shimInstalled = true;
}

/**
 * Rewrites ESM import statements for external modules to use global references.
 *
 * Transforms:
 *   import * as __ext_react from "react";
 * Into:
 *   const __ext_react = window.__SKILL_EXTERNALS__.react;
 */
export function rewriteExternalImports(source: string): string {
  return source.replace(
    /^import\s+\*\s+as\s+(\w+)\s+from\s+["']([^"']+)["']\s*;?\s*$/gm,
    (_match, alias: string, specifier: string) => {
      const globalRef = EXTERNAL_GLOBALS[specifier];
      if (globalRef) {
        return `const ${alias} = ${globalRef};`;
      }
      // Unknown external — keep original (will fail at runtime, but that's intentional)
      return _match;
    },
  );
}

/**
 * Evaluates a pre-bundled skill UI module source string and returns the exported components.
 *
 * The module is evaluated via a Blob URL + dynamic import. React and ReactDOM are provided
 * as externals — the skill UI build marks them as external, and the host provides them at
 * runtime through a global shim injected before evaluation.
 *
 * Uses the same trust model as `moduleSource` execution: skills are user-installed and their
 * code runs with the same privileges as the web app.
 *
 * @param uiModuleSource - The pre-bundled ESM string from the skill package.
 * @param cacheKey - A unique key for caching (e.g. `${skillId}:${version}`).
 * @returns A map of named exports from the UI module.
 */
export async function loadSkillUIModule(
  uiModuleSource: string,
  cacheKey: string,
): Promise<SkillUIModule> {
  const cached = moduleCache.get(cacheKey);
  if (cached) return cached;

  await ensureGlobalShim();

  const rewritten = rewriteExternalImports(uiModuleSource);
  const blob = new Blob([rewritten], { type: 'application/javascript' });
  const url = URL.createObjectURL(blob);

  try {
    const mod = (await import(/* webpackIgnore: true */ url)) as SkillUIModule;
    moduleCache.set(cacheKey, mod);
    return mod;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Retrieves a specific named component from a loaded skill UI module.
 *
 * @param mod - The loaded skill UI module.
 * @param entryComponent - The export name declared in the manifest's SkillViewDeclaration.
 * @returns The React component, or null if not found or not a valid component.
 */
export function getSkillViewComponent(
  mod: SkillUIModule,
  entryComponent: string,
): SkillUIComponent | null {
  const exported = mod[entryComponent];
  if (typeof exported === 'function') {
    return exported as SkillUIComponent;
  }
  return null;
}

/** Clears the module cache. Primarily for testing. */
export function clearSkillUIModuleCache(): void {
  moduleCache.clear();
}
