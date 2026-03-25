import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SkillList } from '@/components/skills/skill-list';
import { SkillStoreContext } from '@/stores/skill-store-context';
import { createSkillStore, type SkillStoreDeps } from '@/stores/skill-store';
import { createTestSkillStoreDeps, makeSkillDraft, makeSkillPackage } from './skill-store-test-helpers';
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

describe('SkillList', () => {
  it('renders empty state when no drafts or packages', () => {
    render(<SkillList />, { wrapper: Wrapper });
    expect(screen.getByText(/no skills/i)).toBeInTheDocument();
  });

  it('renders draft names with state badges', async () => {
    const draft = makeSkillDraft({ name: 'my-draft-skill' });
    await deps.packageRepo.put(draft);
    await store.getState().loadPackages();

    render(<SkillList />, { wrapper: Wrapper });
    expect(screen.getByText('my-draft-skill')).toBeInTheDocument();
    expect(screen.getByText('Draft')).toBeInTheDocument();
  });

  it('renders package names with lifecycle badges', async () => {
    const pkg = makeSkillPackage({ name: 'active-skill', lifecycleState: 'ready' });
    await deps.packageRepo.put(pkg);
    await store.getState().loadPackages();

    render(<SkillList />, { wrapper: Wrapper });
    expect(screen.getByText('active-skill')).toBeInTheDocument();
    expect(screen.getByText('Ready')).toBeInTheDocument();
  });

  it('clicking a draft selects it', async () => {
    const draft = makeSkillDraft({ name: 'clickable-draft' });
    await deps.packageRepo.put(draft);
    await store.getState().loadPackages();

    render(<SkillList />, { wrapper: Wrapper });
    const user = userEvent.setup();
    await user.click(screen.getByText('clickable-draft'));

    expect(store.getState().activeSkillId).toBe(draft.id);
  });

  it('shows Create Skill button', () => {
    render(<SkillList />, { wrapper: Wrapper });
    expect(screen.getByRole('button', { name: /create skill/i })).toBeInTheDocument();
  });

  it('filters to show only generated skills', async () => {
    const userDraft = makeSkillDraft({ name: 'user-skill', authorship: { origin: 'user' } });
    const agentDraft = makeSkillDraft({ name: 'agent-skill', authorship: { origin: 'agent' }, sourceType: 'generated' });
    await deps.packageRepo.put(userDraft);
    await deps.packageRepo.put(agentDraft);
    await store.getState().loadPackages();

    render(<SkillList />, { wrapper: Wrapper });
    const user = userEvent.setup();

    // Click the 'generated' tab
    await user.click(screen.getByRole('tab', { name: /generated/i }));

    expect(screen.getByText('agent-skill')).toBeInTheDocument();
    expect(screen.queryByText('user-skill')).not.toBeInTheDocument();
  });
});
