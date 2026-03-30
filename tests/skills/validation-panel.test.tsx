import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ValidationPanel } from '@/components/skills/validation-panel';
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

describe('ValidationPanel', () => {
  it('shows Validate button', async () => {
    const draft = makeSkillDraft();
    await deps.packageRepo.put(draft);
    await store.getState().loadPackages();
    store.getState().selectSkill(draft.id);

    render(<ValidationPanel />, { wrapper: Wrapper });
    expect(screen.getByRole('button', { name: /validate/i })).toBeInTheDocument();
  });

  it('after validation with errors shows error list', async () => {
    const draft = makeSkillDraft({ name: '', description: '' });
    await deps.packageRepo.put(draft);
    await store.getState().loadPackages();
    store.getState().selectSkill(draft.id);

    render(<ValidationPanel />, { wrapper: Wrapper });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /validate/i }));

    expect(screen.getByText(/name must be a non-empty string/i)).toBeInTheDocument();
  });

  it('valid draft shows success', async () => {
    const draft = makeSkillDraft({
      name: 'valid',
      description: 'valid desc',
      manifest: makeSkillManifest(),
    });
    await deps.packageRepo.put(draft);
    await store.getState().loadPackages();
    store.getState().selectSkill(draft.id);

    render(<ValidationPanel />, { wrapper: Wrapper });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /validate/i }));

    expect(screen.getByText(/validation passed/i)).toBeInTheDocument();
  });
});
