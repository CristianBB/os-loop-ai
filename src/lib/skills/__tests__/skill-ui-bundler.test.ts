import { describe, it, expect } from 'vitest';
import { bundleSkillUi, type UiBundlerFileFetcher } from '../skill-ui-bundler';

function createFetcher(files: Record<string, string>): UiBundlerFileFetcher {
  return async (path: string) => files[path] ?? null;
}

describe('bundleSkillUi', () => {
  it('bundles a single-file entry that re-exports from one component', async () => {
    const files: Record<string, string> = {
      'ui/index.ts': `export { Greeting } from './greeting';`,
      'ui/greeting.tsx': `
        import { useState } from 'react';
        export function Greeting() { return <div>Hello</div>; }
      `,
    };

    const bundle = await bundleSkillUi(
      createFetcher(files),
      [{ entryComponent: 'Greeting' }],
    );

    expect(bundle).toContain('import * as __ext_react');
    expect(bundle).toContain('import * as __ext_react_jsx_runtime');
    expect(bundle).toContain('export const Greeting = __entry.Greeting');
    expect(bundle).toContain('__modules.set(');
    // Should NOT contain raw TypeScript or JSX
    expect(bundle).not.toContain('<div>');
  });

  it('resolves transitive relative imports', async () => {
    const files: Record<string, string> = {
      'ui/index.ts': `export { App } from './views/app';`,
      'ui/views/app.tsx': `
        import { helper } from '../utils/helper';
        export function App() { return helper(); }
      `,
      'ui/utils/helper.ts': `
        export function helper() { return 'ok'; }
      `,
    };

    const bundle = await bundleSkillUi(
      createFetcher(files),
      [{ entryComponent: 'App' }],
    );

    expect(bundle).toContain('export const App = __entry.App');
    // All three modules should be registered
    expect(bundle).toContain('ui/index.ts');
    expect(bundle).toContain('ui/views/app.tsx');
    expect(bundle).toContain('ui/utils/helper.ts');
  });

  it('resolves imports without file extensions', async () => {
    const files: Record<string, string> = {
      'ui/index.ts': `export { Panel } from './panel';`,
      'ui/panel.tsx': `export function Panel() { return null; }`,
    };

    const bundle = await bundleSkillUi(
      createFetcher(files),
      [{ entryComponent: 'Panel' }],
    );

    expect(bundle).toContain('export const Panel = __entry.Panel');
  });

  it('resolves directory index imports', async () => {
    const files: Record<string, string> = {
      'ui/index.ts': `export { Comp } from './components';`,
      'ui/components/index.ts': `export { Comp } from './comp';`,
      'ui/components/comp.tsx': `export function Comp() { return null; }`,
    };

    const bundle = await bundleSkillUi(
      createFetcher(files),
      [{ entryComponent: 'Comp' }],
    );

    expect(bundle).toContain('export const Comp = __entry.Comp');
  });

  it('keeps external imports as ESM at the top of the bundle', async () => {
    const files: Record<string, string> = {
      'ui/index.ts': `export { View } from './view';`,
      'ui/view.tsx': `
        import { useState } from 'react';
        import { createPortal } from 'react-dom';
        export function View() { const [x] = useState(0); createPortal(null, document.body); return <div>{x}</div>; }
      `,
    };

    const bundle = await bundleSkillUi(
      createFetcher(files),
      [{ entryComponent: 'View' }],
    );

    // Externals should be ESM imports at the top
    expect(bundle).toContain('import * as __ext_react from "react"');
    expect(bundle).toContain('import * as __ext_react_dom from "react-dom"');
    // Should be mapped in __externals
    expect(bundle).toContain('"react": __ext_react');
    expect(bundle).toContain('"react-dom": __ext_react_dom');
  });

  it('exports multiple components declared in views', async () => {
    const files: Record<string, string> = {
      'ui/index.ts': `
        export { ListView } from './list-view';
        export { DetailView } from './detail-view';
      `,
      'ui/list-view.tsx': `export function ListView() { return null; }`,
      'ui/detail-view.tsx': `export function DetailView() { return null; }`,
    };

    const bundle = await bundleSkillUi(
      createFetcher(files),
      [
        { entryComponent: 'ListView' },
        { entryComponent: 'DetailView' },
      ],
    );

    expect(bundle).toContain('export const ListView = __entry.ListView');
    expect(bundle).toContain('export const DetailView = __entry.DetailView');
  });

  it('throws when entry file is missing', async () => {
    const files: Record<string, string> = {};

    await expect(
      bundleSkillUi(createFetcher(files), [{ entryComponent: 'X' }]),
    ).rejects.toThrow(/not found.*ui\/index\.ts/i);
  });

  it('throws when a relative import cannot be resolved', async () => {
    const files: Record<string, string> = {
      'ui/index.ts': `export { Missing } from './missing';`,
    };

    await expect(
      bundleSkillUi(createFetcher(files), [{ entryComponent: 'Missing' }]),
    ).rejects.toThrow(/cannot resolve/i);
  });

  it('handles use client directive without errors', async () => {
    const files: Record<string, string> = {
      'ui/index.ts': `export { Panel } from './panel';`,
      'ui/panel.tsx': `
        'use client';
        export function Panel() { return null; }
      `,
    };

    const bundle = await bundleSkillUi(
      createFetcher(files),
      [{ entryComponent: 'Panel' }],
    );

    expect(bundle).toContain('export const Panel = __entry.Panel');
  });

  it('generates a bundle that has correct module execution order', async () => {
    const files: Record<string, string> = {
      'ui/index.ts': `export { Main } from './main';`,
      'ui/main.tsx': `
        import { dep } from './dep';
        export function Main() { return dep; }
      `,
      'ui/dep.ts': `export const dep = 42;`,
    };

    const bundle = await bundleSkillUi(
      createFetcher(files),
      [{ entryComponent: 'Main' }],
    );

    // dep should appear before main in the bundle (topo order)
    const depIndex = bundle.indexOf('ui/dep.ts');
    const mainIndex = bundle.indexOf('ui/main.tsx');
    const entryIndex = bundle.indexOf('ui/index.ts');
    expect(depIndex).toBeLessThan(mainIndex);
    expect(mainIndex).toBeLessThan(entryIndex);
  });
});
