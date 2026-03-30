import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { SkillViewHost } from '../skill-view-host';
import type { SkillViewDeclaration } from '@/types/skill-manifest';

// Mock the context provider
vi.mock('../skill-ui-context-provider', () => ({
  useSkillUIContext: () => ({
    skillId: 'test-skill-id',
    workspace: null,
    workspaces: [],
    artifacts: [],
    activeRun: null,
    runs: [],
    inputRequests: [],
    bridgeJobs: [],
    answerUserInput: vi.fn(),
    cancelUserInput: vi.fn(),
    pauseRun: vi.fn(),
    cancelRun: vi.fn(),
    continueRun: vi.fn(),
    retryRun: vi.fn(),
    bridgeConnected: false,
    loadWorkspaces: vi.fn(),
    createWorkspace: vi.fn(),
    navigateToWorkspace: vi.fn(),
    navigateToList: vi.fn(),
  }),
}));

// Mock the skill UI loader
vi.mock('@/lib/skills/skill-ui-loader', () => ({
  loadSkillUIModule: vi.fn(),
  getSkillViewComponent: vi.fn(),
}));

import { loadSkillUIModule, getSkillViewComponent } from '@/lib/skills/skill-ui-loader';

const mockLoadModule = vi.mocked(loadSkillUIModule);
const mockGetComponent = vi.mocked(getSkillViewComponent);

const testViews: SkillViewDeclaration[] = [
  {
    viewId: 'workspace-list',
    kind: 'panel',
    entryComponent: 'WorkspaceListView',
    description: 'List view',
  },
];

describe('SkillViewHost', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows error when viewId is not in views array', async () => {
    render(
      <SkillViewHost
        uiModuleSource="export default {}"
        views={testViews}
        viewId="nonexistent"
        cacheKey="test:1"
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/does not declare a view with id "nonexistent"/)).toBeInTheDocument();
    });
  });

  it('shows error when uiModuleSource is null', async () => {
    render(
      <SkillViewHost
        uiModuleSource={null}
        views={testViews}
        viewId="workspace-list"
        cacheKey="test:1"
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/no UI module/)).toBeInTheDocument();
    });
  });

  it('shows error when entry component is not found in module', async () => {
    mockLoadModule.mockResolvedValue({});
    mockGetComponent.mockReturnValue(null);

    render(
      <SkillViewHost
        uiModuleSource="export {}"
        views={testViews}
        viewId="workspace-list"
        cacheKey="test:1"
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByText(/does not export component "WorkspaceListView"/),
      ).toBeInTheDocument();
    });
  });

  it('renders the skill component when everything resolves', async () => {
    const TestView = ({ context }: { context: unknown }) => (
      <div data-testid="skill-view">Skill View Loaded</div>
    );

    mockLoadModule.mockResolvedValue({ WorkspaceListView: TestView });
    mockGetComponent.mockReturnValue(TestView);

    render(
      <SkillViewHost
        uiModuleSource="export function WorkspaceListView() {}"
        views={testViews}
        viewId="workspace-list"
        cacheKey="test:1"
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('skill-view')).toBeInTheDocument();
      expect(screen.getByText('Skill View Loaded')).toBeInTheDocument();
    });
  });

  it('shows loading state initially', () => {
    mockLoadModule.mockReturnValue(new Promise(() => {})); // never resolves

    render(
      <SkillViewHost
        uiModuleSource="export {}"
        views={testViews}
        viewId="workspace-list"
        cacheKey="test:1"
      />,
    );

    expect(screen.getByText('Loading skill view...')).toBeInTheDocument();
  });
});
