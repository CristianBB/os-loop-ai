import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { SkillsLayout } from '@/components/skills/skills-layout';
import { SkillStoreContext } from '@/stores/skill-store-context';
import { createSkillStore, type SkillStoreDeps } from '@/stores/skill-store';
import type { SkillStoreState } from '@/stores/skill-store';
import type { StoreApi } from 'zustand/vanilla';
import {
  createTestSkillStoreDeps,
  makeSkillDraft,
  makeSkillPackage,
  makeSkillManifest,
  makeMarketplaceSkillRef,
  makeMarketplaceSkillDetails,
  makeSkillExportPackage,
} from './skill-store-test-helpers';

let deps: SkillStoreDeps;
let store: StoreApi<SkillStoreState>;

function Wrapper({ children }: { children: React.ReactNode }) {
  return <SkillStoreContext.Provider value={store}>{children}</SkillStoreContext.Provider>;
}

async function seedStore() {
  await store.getState().loadDrafts();
  await store.getState().loadPackages();
  await store.getState().loadInstalledRecords();
}

beforeEach(() => {
  deps = createTestSkillStoreDeps();
  store = createSkillStore(deps);
});

describe('SkillsLayout integration', () => {
  it('renders local drafts and generated drafts in My Skills view', async () => {
    await deps.draftRepo.put(makeSkillDraft({ name: 'local-draft', authorship: { origin: 'user' } }));
    await deps.draftRepo.put(
      makeSkillDraft({
        name: 'agent-generated',
        authorship: { origin: 'agent' },
        sourceType: 'generated',
      }),
    );
    await seedStore();

    render(<SkillsLayout />, { wrapper: Wrapper });

    expect(screen.getByText('local-draft')).toBeInTheDocument();
    expect(screen.getByText('agent-generated')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: /generated/i }));
    expect(screen.getByText('agent-generated')).toBeInTheDocument();
    expect(screen.queryByText('local-draft')).not.toBeInTheDocument();
  });

  it('renders installed skills in Installed view', async () => {
    await deps.packageRepo.put(
      makeSkillPackage({
        name: 'installed-skill',
        lifecycleState: 'installed',
      }),
    );
    await seedStore();

    render(<SkillsLayout />, { wrapper: Wrapper });

    await userEvent.click(screen.getAllByRole('button', { name: /^installed$/i })[0]);
    expect(screen.getByText('installed-skill')).toBeInTheDocument();
    expect(screen.getAllByText('Installed').length).toBeGreaterThan(0);
  });

  it('create draft flow adds a new draft to list', async () => {
    await seedStore();
    render(<SkillsLayout />, { wrapper: Wrapper });

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /create skill/i }));
    await user.type(screen.getByLabelText(/^name$/i), 'new-ui-draft');
    await user.type(screen.getByLabelText(/description/i), 'created in ui');
    await user.click(screen.getByRole('button', { name: /^create$/i }));

    await waitFor(() => {
      expect(screen.getByText('new-ui-draft')).toBeInTheDocument();
    });
  });

  it('editing manifest fields updates draft form state', async () => {
    const draft = makeSkillDraft({
      name: 'editable-draft',
      description: 'manifest edit test',
      manifest: makeSkillManifest({ capabilities: ['search'] }),
    });
    await deps.draftRepo.put(draft);
    await seedStore();

    render(<SkillsLayout />, { wrapper: Wrapper });

    await userEvent.click(screen.getByText('editable-draft'));
    const capabilities = screen.getByLabelText(/capabilities/i);
    await userEvent.clear(capabilities);
    await userEvent.type(capabilities, 'search, summarize');
    await userEvent.tab();

    await waitFor(() => {
      const updated = store.getState().drafts.find((d) => d.id === draft.id);
      expect(updated?.manifest.capabilities).toEqual(['search', 'summarize']);
    });
  });

  it('validation displays structured results with area targeting and draft failure state', async () => {
    const invalid = makeSkillDraft({
      name: 'invalid-draft',
      description: '',
      manifest: { capabilities: [] },
      steps: [{ type: 'tool_call', toolId: '', args: {} }],
    });
    await deps.draftRepo.put(invalid);
    await seedStore();

    render(<SkillsLayout />, { wrapper: Wrapper });

    const user = userEvent.setup();
    await user.click(screen.getByText('invalid-draft'));
    await user.click(screen.getAllByRole('button', { name: /^validate$/i })[0]);

    await waitFor(() => {
      expect(screen.getAllByText(/validation failed/i).length).toBeGreaterThan(0);
    });
    expect(screen.getAllByText(/manifest/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/steps/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/validation failed/i).length).toBeGreaterThan(0);
  });

  it('execution test flow renders structured output', async () => {
    const draft = makeSkillDraft({
      name: 'exec-draft',
      manifest: makeSkillManifest(),
      steps: [{ type: 'return', value: 'done' }],
    });
    await deps.draftRepo.put(draft);
    await seedStore();

    render(<SkillsLayout />, { wrapper: Wrapper });

    const user = userEvent.setup();
    await user.click(screen.getByText('exec-draft'));
    await user.click(screen.getByRole('button', { name: /test run/i }));

    await waitFor(() => {
      expect(screen.getByText(/completed/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('columnheader', { name: /type/i })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /duration/i })).toBeInTheDocument();
  });

  it('activate flow updates UI state to ready package', async () => {
    const draft = makeSkillDraft({
      name: 'activatable-ui',
      description: 'ready flow',
      manifest: makeSkillManifest(),
    });
    await deps.draftRepo.put(draft);
    await seedStore();

    render(<SkillsLayout />, { wrapper: Wrapper });

    const user = userEvent.setup();
    await user.click(screen.getByText('activatable-ui'));
    await user.click(screen.getByRole('button', { name: /^activate$/i }));

    await user.click(screen.getByRole('button', { name: /^my skills$/i }));
    await waitFor(() => {
      expect(screen.getAllByText('activatable-ui').length).toBeGreaterThan(0);
    });
  });

  it('marketplace detail + install flow updates installed list', async () => {
    const ref = makeMarketplaceSkillRef({ marketplaceId: 'mp-layout-001', name: 'marketplace-detail' });
    deps = createTestSkillStoreDeps({
      remoteAdapterConfig: {
        searchResults: {
          query: 'market',
          results: [ref],
          totalCount: 1,
          page: 1,
          pageSize: 20,
        },
        skillDetails: makeMarketplaceSkillDetails({ ref, latestVersion: '1.0.0' }),
        skillPackage: makeSkillExportPackage({ name: ref.name, version: '1.0.0' }),
      },
    });
    store = createSkillStore(deps);
    await seedStore();

    render(<SkillsLayout />, { wrapper: Wrapper });
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /^marketplace$/i }));
    await user.type(screen.getByPlaceholderText(/search skills/i), 'market');
    await user.click(screen.getByRole('button', { name: /^search$/i }));

    await waitFor(() => {
      expect(screen.getAllByText('marketplace-detail').length).toBeGreaterThan(0);
    });

    await user.click(screen.getByText('marketplace-detail'));
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /^install$/i }).length).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: /^install$/i }));

    await user.click(screen.getAllByRole('button', { name: /^installed$/i })[0]);
    await waitFor(() => {
      expect(screen.getAllByText('marketplace-detail').length).toBeGreaterThan(0);
    });
  });

  it('fork flow creates local editable draft entry', async () => {
    const pkg = makeSkillPackage({
      name: 'fork-me',
      sourceType: 'marketplace',
      lifecycleState: 'installed',
    });
    await deps.packageRepo.put(pkg);
    await seedStore();

    render(<SkillsLayout />, { wrapper: Wrapper });
    const user = userEvent.setup();

    await user.click(screen.getAllByRole('button', { name: /^installed$/i })[0]);
    await user.click(screen.getByText('fork-me'));
    await user.click(screen.getByRole('button', { name: /fork to local/i }));

    await user.click(screen.getByRole('button', { name: /^my skills$/i }));
    await waitFor(() => {
      expect(screen.getAllByText('fork-me').length).toBeGreaterThan(0);
    });
  });

  it('setup/configuration flow saves config and marks configured', async () => {
    const pkg = makeSkillPackage({
      name: 'configurable',
      sourceType: 'marketplace',
      lifecycleState: 'installed',
      configSchema: {
        type: 'object',
        required: ['apiKey'],
        properties: {
          apiKey: { type: 'string', title: 'API Key' },
          retries: { type: 'number', title: 'Retries', default: 2 },
          enabled: { type: 'boolean', title: 'Enabled', default: true },
          mode: { type: 'string', enum: ['safe', 'fast'], title: 'Mode', default: 'safe' },
        },
      },
    });
    await deps.packageRepo.put(pkg);
    await seedStore();

    render(<SkillsLayout />, { wrapper: Wrapper });
    const user = userEvent.setup();

    await user.click(screen.getAllByRole('button', { name: /^installed$/i })[0]);
    await user.click(screen.getByText('configurable'));

    expect(screen.getByRole('heading', { name: /skill setup/i })).toBeInTheDocument();

    await user.type(screen.getByLabelText(/api key/i), 'secret-key');
    await user.click(screen.getByRole('button', { name: /save configuration/i }));

    await waitFor(() => {
      const configuredBadge = screen.getAllByText(/configured/i);
      expect(configuredBadge.length).toBeGreaterThan(0);
    });
  });

  it('shows trust and update indicators in package detail', async () => {
    const pkg = makeSkillPackage({
      id: '01942e8f-b000-7000-8000-000000000999' as import('@/types').UUIDv7,
      name: 'stateful-market-skill',
      sourceType: 'marketplace',
      lifecycleState: 'update_available',
      version: '1.0.0',
      trustMetadata: {
        verified: true,
        installCount: 100,
        rating: 4.2,
        ratingCount: 12,
        lastAuditedAt: '2025-06-01T00:00:00.000Z' as import('@/types').IsoDateString,
        securityStatus: 'audited',
      },
    });
    await deps.packageRepo.put(pkg);
    await deps.installedSkillRepo.put({
      skillId: pkg.id,
      marketplaceId: 'mp-state-1',
      installedVersion: '1.0.0',
      latestVersion: '1.1.0',
      installedAt: '2025-06-01T00:00:00.000Z' as import('@/types').IsoDateString,
      lastCheckedAt: '2025-06-01T00:00:00.000Z' as import('@/types').IsoDateString,
    });
    await seedStore();

    render(<SkillsLayout />, { wrapper: Wrapper });
    const user = userEvent.setup();

    await user.click(screen.getAllByRole('button', { name: /^installed$/i })[0]);
    await user.click(screen.getByText('stateful-market-skill'));

    expect(screen.getAllByText(/verified/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/update:/i)).toBeInTheDocument();
    expect(screen.getAllByText(/update available/i).length).toBeGreaterThan(0);
  });
});
