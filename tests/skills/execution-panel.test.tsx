import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ExecutionPanel } from '@/components/skills/execution-panel';
import { SkillStoreContext } from '@/stores/skill-store-context';
import { createSkillStore, type SkillStoreDeps } from '@/stores/skill-store';
import { createTestSkillStoreDeps, makeSkillDraft } from './skill-store-test-helpers';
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

describe('ExecutionPanel', () => {
  it('shows Test Run button', async () => {
    const draft = makeSkillDraft();
    await deps.packageRepo.put(draft);
    await store.getState().loadPackages();
    store.getState().selectSkill(draft.id);

    render(<ExecutionPanel />, { wrapper: Wrapper });
    expect(screen.getByRole('button', { name: /test run/i })).toBeInTheDocument();
  });

  it('shows args input', async () => {
    const draft = makeSkillDraft();
    await deps.packageRepo.put(draft);
    await store.getState().loadPackages();
    store.getState().selectSkill(draft.id);

    render(<ExecutionPanel />, { wrapper: Wrapper });
    expect(screen.getByLabelText(/arguments/i)).toBeInTheDocument();
  });

  it('after execution shows overall status', async () => {
    const draft = makeSkillDraft({ moduleSource: 'exports.execute = async function(ctx) { return "hello"; };' });
    await deps.packageRepo.put(draft);
    await store.getState().loadPackages();
    store.getState().selectSkill(draft.id);

    render(<ExecutionPanel />, { wrapper: Wrapper });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /test run/i }));

    await waitFor(() => {
      expect(screen.getByText(/completed/i)).toBeInTheDocument();
    });
  });

  it('shows execution results', async () => {
    const draft = makeSkillDraft({ moduleSource: 'exports.execute = async function(ctx) { return "hello"; };' });
    await deps.packageRepo.put(draft);
    await store.getState().loadPackages();
    store.getState().selectSkill(draft.id);

    render(<ExecutionPanel />, { wrapper: Wrapper });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /test run/i }));

    await waitFor(() => {
      expect(screen.getByText(/completed/i)).toBeInTheDocument();
    });
  });
});
