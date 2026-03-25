import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CreateDraftDialog } from '@/components/skills/create-draft-dialog';
import { SkillStoreContext } from '@/stores/skill-store-context';
import { createSkillStore, type SkillStoreDeps } from '@/stores/skill-store';
import { createTestSkillStoreDeps } from './skill-store-test-helpers';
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

describe('CreateDraftDialog', () => {
  it('renders form fields', () => {
    render(<CreateDraftDialog open onClose={() => {}} />, { wrapper: Wrapper });
    expect(screen.getByLabelText(/name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/description/i)).toBeInTheDocument();
  });

  it('submitting with valid data calls createDraft', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(<CreateDraftDialog open onClose={onClose} />, { wrapper: Wrapper });

    await user.type(screen.getByLabelText(/name/i), 'my-new-skill');
    await user.type(screen.getByLabelText(/description/i), 'Does something cool');
    await user.click(screen.getByRole('button', { name: /create/i }));

    expect(store.getState().packages).toHaveLength(1);
    expect(store.getState().packages[0].name).toBe('my-new-skill');
    expect(onClose).toHaveBeenCalled();
  });

  it('submitting with empty name shows validation error', async () => {
    const user = userEvent.setup();

    render(<CreateDraftDialog open onClose={() => {}} />, { wrapper: Wrapper });

    await user.click(screen.getByRole('button', { name: /create/i }));

    expect(screen.getByText(/name is required/i)).toBeInTheDocument();
    expect(store.getState().packages).toHaveLength(0);
  });

  it('does not render when not open', () => {
    render(<CreateDraftDialog open={false} onClose={() => {}} />, { wrapper: Wrapper });
    expect(screen.queryByLabelText(/name/i)).not.toBeInTheDocument();
  });
});
