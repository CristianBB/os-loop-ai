import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DraftEditor } from '@/components/skills/draft-editor';
import { SkillStoreContext } from '@/stores/skill-store-context';
import { createSkillStore, type SkillStoreDeps } from '@/stores/skill-store';
import { createTestSkillStoreDeps, makeSkillDraft, makeSkillManifest } from './skill-store-test-helpers';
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

describe('DraftEditor', () => {
  it('renders nothing when no draft is selected', () => {
    const { container } = render(<DraftEditor />, { wrapper: Wrapper });
    expect(container.textContent).toBe('');
  });

  it('renders selected draft fields', async () => {
    const draft = makeSkillDraft({ name: 'test-skill', description: 'A test', manifest: makeSkillManifest() });
    await deps.packageRepo.put(draft);
    await store.getState().loadPackages();
    store.getState().selectSkill(draft.id);

    render(<DraftEditor />, { wrapper: Wrapper });

    expect(screen.getByDisplayValue('test-skill')).toBeInTheDocument();
    expect(screen.getByDisplayValue('A test')).toBeInTheDocument();
  });

  it('editing name calls updateDraft', async () => {
    const draft = makeSkillDraft({ name: 'old-name' });
    await deps.packageRepo.put(draft);
    await store.getState().loadPackages();
    store.getState().selectSkill(draft.id);

    render(<DraftEditor />, { wrapper: Wrapper });
    const user = userEvent.setup();

    const nameInput = screen.getByDisplayValue('old-name');
    await user.clear(nameInput);
    await user.type(nameInput, 'new-name');
    await user.tab(); // blur to trigger save

    expect(store.getState().packages[0].name).toBe('new-name');
  });

  it('shows manifest section', async () => {
    const draft = makeSkillDraft({ manifest: makeSkillManifest() });
    await deps.packageRepo.put(draft);
    await store.getState().loadPackages();
    store.getState().selectSkill(draft.id);

    render(<DraftEditor />, { wrapper: Wrapper });

    expect(screen.getByText(/manifest/i)).toBeInTheDocument();
  });

  it('shows module source section', async () => {
    const draft = makeSkillDraft();
    await deps.packageRepo.put(draft);
    await store.getState().loadPackages();
    store.getState().selectSkill(draft.id);

    render(<DraftEditor />, { wrapper: Wrapper });

    expect(screen.getByText(/module source/i)).toBeInTheDocument();
  });

  it('shows config schema section', async () => {
    const draft = makeSkillDraft();
    await deps.packageRepo.put(draft);
    await store.getState().loadPackages();
    store.getState().selectSkill(draft.id);

    render(<DraftEditor />, { wrapper: Wrapper });

    const matches = screen.getAllByText(/config schema/i);
    expect(matches.length).toBeGreaterThan(0);
  });
});
