import type { ComponentType } from 'react';
import type { SkillViewProps } from '@/types/skill-ui-context';

export type SkillUIComponent = ComponentType<SkillViewProps>;

export interface SkillUIModule {
  [exportName: string]: SkillUIComponent | unknown;
}

const moduleCache = new Map<string, SkillUIModule>();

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

  const blob = new Blob([uiModuleSource], { type: 'application/javascript' });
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
