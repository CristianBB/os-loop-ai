import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SkillActionsBar } from '@/components/skills/skill-actions-bar';
import { SkillStoreContext } from '@/stores/skill-store-context';
import { createSkillStore, type SkillStoreDeps } from '@/stores/skill-store';
import { createTestSkillStoreDeps, makeSkillDraft, makeSkillManifest, makeSkillPackage } from './skill-store-test-helpers';
import { buildFromLegacyPackage } from './skill-test-helpers';
import type { StoreApi } from 'zustand/vanilla';
import type { SkillStoreState } from '@/stores/skill-store';
import React from 'react';

let deps: SkillStoreDeps;
let store: StoreApi<SkillStoreState>;

function Wrapper({ children }: { children: React.ReactNode }) {
  return <SkillStoreContext.Provider value={store}>{children}</SkillStoreContext.Provider>;
}

beforeEach(() => {
  deps = createTestSkillStoreDeps();
  store = createSkillStore(deps);
});

describe('SkillActionsBar', () => {
  it('shows validate button for draft', async () => {
    const draft = makeSkillDraft();
    await deps.packageRepo.put(draft);
    await store.getState().loadPackages();
    store.getState().selectSkill(draft.id);

    render(<SkillActionsBar />, { wrapper: Wrapper });
    expect(screen.getByRole('button', { name: /validate/i })).toBeInTheDocument();
  });

  it('shows activate button for draft', async () => {
    const draft = makeSkillDraft();
    await deps.packageRepo.put(draft);
    await store.getState().loadPackages();
    store.getState().selectSkill(draft.id);

    render(<SkillActionsBar />, { wrapper: Wrapper });
    expect(screen.getByRole('button', { name: /activate/i })).toBeInTheDocument();
  });

  it('activate button triggers activation for valid draft', async () => {
    const draft = makeSkillDraft({ name: 'valid-skill', description: 'Test', manifest: makeSkillManifest() });
    await deps.packageRepo.put(draft);
    await store.getState().loadPackages();
    store.getState().selectSkill(draft.id);

    render(<SkillActionsBar />, { wrapper: Wrapper });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /activate/i }));

    await waitFor(() => {
      expect(store.getState().packages.length).toBeGreaterThan(0);
    });
  });

  it('shows delete button for draft', async () => {
    const draft = makeSkillDraft();
    await deps.packageRepo.put(draft);
    await store.getState().loadPackages();
    store.getState().selectSkill(draft.id);

    render(<SkillActionsBar />, { wrapper: Wrapper });
    expect(screen.getByRole('button', { name: /delete/i })).toBeInTheDocument();
  });

  it('shows disable button for installed package', async () => {
    const pkg = makeSkillPackage({ lifecycleState: 'installed' });
    await deps.packageRepo.put(pkg);
    const { definition, version, instance } = buildFromLegacyPackage(pkg);
    deps.skillRegistry.register(definition, version, instance);
    await store.getState().loadPackages();
    store.getState().selectSkill(pkg.id);

    render(<SkillActionsBar />, { wrapper: Wrapper });
    expect(screen.getByRole('button', { name: /disable/i })).toBeInTheDocument();
  });

  it('shows delete button for installed package', async () => {
    const pkg = makeSkillPackage({ lifecycleState: 'installed' });
    await deps.packageRepo.put(pkg);
    const { definition, version, instance } = buildFromLegacyPackage(pkg);
    deps.skillRegistry.register(definition, version, instance);
    await store.getState().loadPackages();
    store.getState().selectSkill(pkg.id);

    render(<SkillActionsBar />, { wrapper: Wrapper });
    expect(screen.getByRole('button', { name: /delete/i })).toBeInTheDocument();
  });

  it('deletes installed package when delete is clicked', async () => {
    const user = userEvent.setup();
    const pkg = makeSkillPackage({ lifecycleState: 'installed' });
    await deps.packageRepo.put(pkg);
    const { definition, version, instance } = buildFromLegacyPackage(pkg);
    deps.skillRegistry.register(definition, version, instance);
    await store.getState().loadPackages();
    store.getState().selectSkill(pkg.id);

    render(<SkillActionsBar />, { wrapper: Wrapper });
    await user.click(screen.getByRole('button', { name: /delete/i }));

    expect(store.getState().packages).toHaveLength(0);
    expect(store.getState().activeSkillId).toBeNull();
  });
});
