import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ImportDialog } from '@/components/skills/import-dialog';
import { ExportDialog } from '@/components/skills/export-dialog';
import { SkillStoreContext } from '@/stores/skill-store-context';
import { createSkillStore, type SkillStoreDeps } from '@/stores/skill-store';
import { createTestSkillStoreDeps, makeSkillPackage, makeSkillExportPackage } from './skill-store-test-helpers';
import { serializeExportPackage } from '@/lib/skills/skill-import-export-service';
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

describe('ImportDialog', () => {
  it('renders textarea for JSON input', () => {
    render(<ImportDialog open onClose={() => {}} />, { wrapper: Wrapper });
    expect(screen.getByLabelText(/paste skill json/i)).toBeInTheDocument();
  });

  it('valid JSON import creates draft', async () => {
    const exportPkg = makeSkillExportPackage({ name: 'imported' });
    const json = serializeExportPackage(exportPkg);
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(<ImportDialog open onClose={onClose} />, { wrapper: Wrapper });

    // Use paste instead of type to avoid keyboard parsing issues with JSON
    const textarea = screen.getByLabelText(/paste skill json/i);
    await user.click(textarea);
    await user.paste(json);
    await user.click(screen.getByRole('button', { name: /import/i }));

    await waitFor(() => {
      expect(store.getState().packages).toHaveLength(1);
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('invalid JSON shows error', async () => {
    const user = userEvent.setup();

    render(<ImportDialog open onClose={() => {}} />, { wrapper: Wrapper });
    await user.type(screen.getByLabelText(/paste skill json/i), 'not-json');
    await user.click(screen.getByRole('button', { name: /import/i }));

    await waitFor(() => {
      expect(screen.getByText(/invalid json syntax/i)).toBeInTheDocument();
    });
  });

  it('renders file input with .json accept', () => {
    render(<ImportDialog open onClose={() => {}} />, { wrapper: Wrapper });
    const fileInput = screen.getByTestId('file-input');
    expect(fileInput).toBeInTheDocument();
    expect(fileInput).toHaveAttribute('accept', '.json');
  });

  it('renders browse file button', () => {
    render(<ImportDialog open onClose={() => {}} />, { wrapper: Wrapper });
    expect(screen.getByRole('button', { name: /browse file/i })).toBeInTheDocument();
  });

  it('shows preview when valid JSON is pasted', async () => {
    const exportPkg = makeSkillExportPackage({ name: 'preview-skill', description: 'A test skill' });
    const json = serializeExportPackage(exportPkg);
    const user = userEvent.setup();

    render(<ImportDialog open onClose={() => {}} />, { wrapper: Wrapper });

    const textarea = screen.getByLabelText(/paste skill json/i);
    await user.click(textarea);
    await user.paste(json);

    await waitFor(() => {
      expect(screen.getByTestId('import-preview')).toBeInTheDocument();
    });
    const preview = screen.getByTestId('import-preview');
    expect(preview.textContent).toContain('preview-skill');
    expect(preview.textContent).toContain('A test skill');
  });

  it('does not show preview for invalid JSON', async () => {
    const user = userEvent.setup();

    render(<ImportDialog open onClose={() => {}} />, { wrapper: Wrapper });

    await user.type(screen.getByLabelText(/paste skill json/i), 'not-json');
    expect(screen.queryByTestId('import-preview')).not.toBeInTheDocument();
  });

  it('shows structured error for wrong format version', async () => {
    const user = userEvent.setup();
    const badPkg = JSON.stringify({ formatVersion: '1.0', name: 'bad' });

    render(<ImportDialog open onClose={() => {}} />, { wrapper: Wrapper });

    const textarea = screen.getByLabelText(/paste skill json/i);
    await user.click(textarea);
    await user.paste(badPkg);
    await user.click(screen.getByRole('button', { name: /import/i }));

    await waitFor(() => {
      expect(screen.getByText(/not a valid skill export package/i)).toBeInTheDocument();
    });
  });

  it('shows structured error for missing required fields', async () => {
    const user = userEvent.setup();
    const incompletePkg = JSON.stringify({ formatVersion: '2.0' });

    render(<ImportDialog open onClose={() => {}} />, { wrapper: Wrapper });

    const textarea = screen.getByLabelText(/paste skill json/i);
    await user.click(textarea);
    await user.paste(incompletePkg);
    await user.click(screen.getByRole('button', { name: /import/i }));

    await waitFor(() => {
      expect(screen.getByText(/incomplete skill package/i)).toBeInTheDocument();
    });
  });
});

describe('ExportDialog', () => {
  it('shows serialized JSON', async () => {
    const pkg = makeSkillPackage({ name: 'exported-skill', sourceType: 'local' });
    await deps.packageRepo.put(pkg);

    const json = await store.getState().exportSkill(pkg.id);

    render(<ExportDialog open onClose={() => {}} json={json} />, { wrapper: Wrapper });
    expect(screen.getByText(/exported-skill/)).toBeInTheDocument();
  });

  it('shows copy button', async () => {
    render(<ExportDialog open onClose={() => {}} json='{"test": true}' />, { wrapper: Wrapper });
    expect(screen.getByRole('button', { name: /copy/i })).toBeInTheDocument();
  });
});
