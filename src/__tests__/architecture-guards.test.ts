import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { buildCoreAgentPrompt } from '@/lib/runtime/core-agent-prompt';

const SRC_DIR = path.resolve(__dirname, '..');

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory() && entry.name !== 'node_modules' && entry.name !== '.next') {
      results.push(...collectTsFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('Architecture guards', () => {
  it('src/app/studio/ directory must not exist', () => {
    const studioDir = path.join(SRC_DIR, 'app', 'studio');
    expect(fs.existsSync(studioDir)).toBe(false);
  });

  it('src/components/studio/ directory must not exist', () => {
    const studioDir = path.join(SRC_DIR, 'components', 'studio');
    expect(fs.existsSync(studioDir)).toBe(false);
  });

  it('src/types/studio.ts must not exist', () => {
    const studioTypes = path.join(SRC_DIR, 'types', 'studio.ts');
    expect(fs.existsSync(studioTypes)).toBe(false);
  });

  it('no source file imports from @/types/studio', () => {
    const files = collectTsFiles(SRC_DIR);
    const violations: string[] = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      if (/from\s+['"]@\/types\/studio['"]/.test(content)) {
        violations.push(path.relative(SRC_DIR, file));
      }
    }

    expect(violations).toEqual([]);
  });

  it('no source file imports from @/components/studio/', () => {
    const files = collectTsFiles(SRC_DIR);
    const violations: string[] = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      if (/from\s+['"]@\/components\/studio\//.test(content)) {
        violations.push(path.relative(SRC_DIR, file));
      }
    }

    expect(violations).toEqual([]);
  });

  it('no source file imports from @/hooks/use-studio', () => {
    const files = collectTsFiles(SRC_DIR);
    const violations: string[] = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      if (/from\s+['"]@\/hooks\/use-studio/.test(content)) {
        violations.push(path.relative(SRC_DIR, file));
      }
    }

    expect(violations).toEqual([]);
  });

  it('sidebar does not hardcode /skill/ routes', () => {
    const sidebarPath = path.join(SRC_DIR, 'components', 'layout', 'sidebar-nav.tsx');
    const content = fs.readFileSync(sidebarPath, 'utf-8');
    expect(content).not.toMatch(/['"]\/skill\//);
  });

  it('generic skill routes exist at src/app/skill/[skillSlug]/', () => {
    const listRoute = path.join(SRC_DIR, 'app', 'skill', '[skillSlug]', 'page.tsx');
    const detailRoute = path.join(
      SRC_DIR,
      'app',
      'skill',
      '[skillSlug]',
      '[workspaceId]',
      'page.tsx',
    );
    expect(fs.existsSync(listRoute)).toBe(true);
    expect(fs.existsSync(detailRoute)).toBe(true);
  });

  it('core agent prompt contains skill dispatcher handoff rules', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Guard', language: 'en' });
    expect(prompt).toContain('## Skill Dispatcher Handoff');
    expect(prompt).toContain('MUST NOT continue');
    expect(prompt).toContain('hasViews');
  });

  it('InboxItem type includes skillSlug and skillHasViews fields', () => {
    // This guard prevents accidental removal of skill-aware routing fields.
    const inboxTypePath = path.join(SRC_DIR, 'types', 'inbox.ts');
    const content = fs.readFileSync(inboxTypePath, 'utf-8');
    expect(content).toContain('skillSlug');
    expect(content).toContain('skillHasViews');
  });

  it('workspaces page resolves skill views for routing', () => {
    const workspacesPagePath = path.join(SRC_DIR, 'app', 'workspaces', 'page.tsx');
    const content = fs.readFileSync(workspacesPagePath, 'utf-8');
    // Must contain skill-aware link generation, not just /workspaces/
    expect(content).toContain('/skill/');
    expect(content).toContain('hasViews');
  });

  it('inbox page routes to skill views when available', () => {
    const inboxPagePath = path.join(SRC_DIR, 'app', 'inbox', 'page.tsx');
    const content = fs.readFileSync(inboxPagePath, 'utf-8');
    expect(content).toContain('skillHasViews');
    expect(content).toContain('/skill/');
  });

  it('generic workspace detail page redirects to skill views', () => {
    const detailPagePath = path.join(SRC_DIR, 'app', 'workspaces', '[workspaceId]', 'page.tsx');
    const content = fs.readFileSync(detailPagePath, 'utf-8');
    expect(content).toContain('router.replace');
    expect(content).toContain('/skill/');
  });
});
