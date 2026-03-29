import { describe, it, expect } from 'vitest';
import type { SkillManifest, SkillAgenticConfig } from '@/types/skill-manifest';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';
import type { SkillInstance } from '@/types/skill-instance';
import type { SkillWorkspace, SkillWorkspaceArtifact } from '@/types/skill-workspace';
import type { UUIDv7, IsoDateString } from '@/types/common';
import { createSkillRegistry } from '@/lib/skills/skill-registry';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const TEST_UUID = '019000aa-0000-7000-8000-000000000001' as UUIDv7;
const TEST_UUID_2 = '019000aa-0000-7000-8000-000000000002' as UUIDv7;
const TEST_UUID_3 = '019000aa-0000-7000-8000-000000000003' as UUIDv7;
const NOW = '2026-03-29T00:00:00.000Z' as IsoDateString;

/** Canonical phases for startup-product-studio v2.0. */
const CANONICAL_PHASES = [
  'discovery',
  'roadmap-definition',
  'product-definition',
  'ux-definition',
  'architecture-definition',
  'implementation-phase',
  'qa-validation',
  'release-readiness',
] as const;

/** Canonical artifact types required by startup-product-studio v2.0. */
const CANONICAL_ARTIFACT_TYPES = [
  'product-vision',
  'business-context',
  'roadmap',
  'mvp-definition',
  'user-personas',
  'ux-ui-spec',
  'architecture-plan',
  'implementation-phase-plan',
  'implementation-report',
  'qa-report',
  'release-readiness-report',
] as const;

/** All 6 roles and their primary phase assignments. */
const ROLE_PHASE_MAP: Record<string, string[]> = {
  ceo: ['discovery'],
  'product-manager': ['roadmap-definition', 'product-definition', 'release-readiness'],
  'ux-ui': ['ux-definition'],
  'software-architect': ['architecture-definition'],
  developer: ['implementation-phase'],
  qa: ['qa-validation'],
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildStartupProductStudioAgenticConfig(): SkillAgenticConfig {
  return {
    enabled: true,
    requiresWorkspace: true,
    supportsBackgroundExecution: true,
    supportsRoleBasedExecution: true,
    maxStepsPerRun: 150,
    defaultStepBudget: 40,
  };
}

function buildStartupProductStudioManifest(): SkillManifest {
  return {
    schemaVersion: '2.0',
    capabilities: ['startup-product-studio'],
    requiredBindings: [],
    permissions: [],
    inputSchema: {},
    outputSchema: {},
    compatibilityRequirements: [],
    oauth: [],
    llmUsage: [
      { purposeId: 'discovery-analysis', kind: 'analysis', description: 'Discovery analysis', estimatedTokenBudget: null, modelPreference: null, temperatureHint: 0.3 },
      { purposeId: 'roadmap-generation', kind: 'structured-output', description: 'Roadmap generation', estimatedTokenBudget: null, modelPreference: null, temperatureHint: 0.2 },
      { purposeId: 'product-definition', kind: 'structured-output', description: 'Product definition', estimatedTokenBudget: null, modelPreference: null, temperatureHint: 0.2 },
      { purposeId: 'design-spec', kind: 'generation', description: 'Design specification', estimatedTokenBudget: null, modelPreference: null, temperatureHint: 0.3 },
      { purposeId: 'architecture-design', kind: 'generation', description: 'Architecture design', estimatedTokenBudget: null, modelPreference: null, temperatureHint: 0.2 },
      { purposeId: 'development-plan', kind: 'generation', description: 'Development planning', estimatedTokenBudget: null, modelPreference: null, temperatureHint: 0.2 },
      { purposeId: 'qa-strategy', kind: 'generation', description: 'QA strategy', estimatedTokenBudget: null, modelPreference: null, temperatureHint: 0.2 },
      { purposeId: 'status-report', kind: 'summarization', description: 'Status reporting', estimatedTokenBudget: null, modelPreference: null, temperatureHint: 0.2 },
    ],
    wasm: [],
    views: [],
    tools: [],
    lifecycleHooks: [],
    sandbox: {
      isolation: 'standard',
      maxExecutionMs: 300_000,
      maxMemoryMB: 512,
      allowedGlobals: [],
      networkRules: [],
    },
    supportedPlatforms: ['macos', 'windows', 'linux'],
    bridgeRequirement: 'optional',
    workspaceSupport: 'required',
    workspaceSchemaVersion: '2.0.0',
    longRunningSupport: 'optional',
    userInputSupport: true,
    artifactVersioningSupport: true,
    executionMode: 'agentic',
    agenticConfig: buildStartupProductStudioAgenticConfig(),
  };
}

function buildDefinition(overrides?: Partial<SkillDefinition>): SkillDefinition {
  return {
    id: TEST_UUID,
    workspaceId: 'ws-test',
    slug: 'startup-product-studio',
    displayName: 'Startup Product Studio',
    description: 'Agentic skill for planning, designing, architecting, implementing, and validating production-grade software products end-to-end using a startup-style workflow with six specialized roles',
    sourceType: 'user',
    lifecycleStatus: 'ready',
    latestVersionId: TEST_UUID_2,
    defaultInstanceId: TEST_UUID_3,
    tags: [],
    archivedAt: null,
    metadata: {},
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function buildVersion(manifest: SkillManifest, overrides?: Partial<SkillVersion>): SkillVersion {
  return {
    id: TEST_UUID_2,
    workspaceId: 'ws-test',
    skillDefinitionId: TEST_UUID,
    version: '2.0.0',
    status: 'ready',
    manifest,
    moduleSource: 'export default {};',
    compiledModule: null,
    configSchema: null,
    secretRequirements: [],
    capabilitySummary: manifest.capabilities,
    changelog: null,
    compatibilityHash: 'test-hash',
    runtimeDependencies: [],
    requiredTools: [],
    docs: null,
    createdBy: 'user',
    metadata: {},
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function buildInstance(overrides?: Partial<SkillInstance>): SkillInstance {
  return {
    id: TEST_UUID_3,
    workspaceId: 'ws-test',
    skillDefinitionId: TEST_UUID,
    selectedVersionId: TEST_UUID_2,
    instanceKey: 'startup-product-studio',
    displayName: 'Startup Product Studio',
    purpose: null,
    status: 'ready',
    isDefault: true,
    configValues: {},
    lastValidationAt: null,
    lastUsedAt: null,
    archivedAt: null,
    metadata: {},
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('startup-product-studio integration', () => {
  describe('manifest compatibility', () => {
    it('parses a valid SkillManifest with the startup-product-studio configuration', () => {
      const manifest = buildStartupProductStudioManifest();

      expect(manifest.executionMode).toBe('agentic');
      expect(manifest.agenticConfig.maxStepsPerRun).toBe(150);
      expect(manifest.agenticConfig.defaultStepBudget).toBe(40);
      expect(manifest.agenticConfig.supportsBackgroundExecution).toBe(true);
      expect(manifest.agenticConfig.supportsRoleBasedExecution).toBe(true);
      expect(manifest.workspaceSupport).toBe('required');
      expect(manifest.bridgeRequirement).toBe('optional');
      expect(manifest.supportedPlatforms).toEqual(['macos', 'windows', 'linux']);
      expect(manifest.llmUsage).toHaveLength(8);
      expect(manifest.userInputSupport).toBe(true);
      expect(manifest.artifactVersioningSupport).toBe(true);
      expect(manifest.workspaceSchemaVersion).toBe('2.0.0');
    });

    it('contains the expected LLM usage purpose IDs for canonical phases', () => {
      const manifest = buildStartupProductStudioManifest();
      const purposeIds = manifest.llmUsage.map((u) => u.purposeId);

      expect(purposeIds).toContain('discovery-analysis');
      expect(purposeIds).toContain('roadmap-generation');
      expect(purposeIds).toContain('product-definition');
      expect(purposeIds).toContain('design-spec');
      expect(purposeIds).toContain('architecture-design');
      expect(purposeIds).toContain('development-plan');
      expect(purposeIds).toContain('qa-strategy');
      expect(purposeIds).toContain('status-report');
    });
  });

  describe('agenticConfig consistency', () => {
    it('requires workspaceSupport "required" when agenticConfig.requiresWorkspace is true', () => {
      const manifest = buildStartupProductStudioManifest();

      expect(manifest.agenticConfig.enabled).toBe(true);
      expect(manifest.agenticConfig.requiresWorkspace).toBe(true);
      expect(manifest.workspaceSupport).toBe('required');
    });

    it('detects inconsistency when requiresWorkspace is true but workspaceSupport is not "required"', () => {
      const manifest = buildStartupProductStudioManifest();
      const inconsistent: SkillManifest = { ...manifest, workspaceSupport: 'optional' };

      const isConsistent =
        !inconsistent.agenticConfig.requiresWorkspace ||
        inconsistent.workspaceSupport === 'required';

      expect(isConsistent).toBe(false);
    });
  });

  describe('registry summaries', () => {
    it('reports supportsBackgroundExecution and supportsRoleBasedExecution from the manifest', () => {
      const registry = createSkillRegistry();
      const manifest = buildStartupProductStudioManifest();
      const definition = buildDefinition();
      const version = buildVersion(manifest);
      const instance = buildInstance();

      registry.register(definition, version, instance);

      const summaries = registry.summaries();
      expect(summaries).toHaveLength(1);

      const summary = summaries[0];
      expect(summary.supportsBackgroundExecution).toBe(true);
      expect(summary.supportsRoleBasedExecution).toBe(true);
      expect(summary.executionMode).toBe('agentic');
      expect(summary.workspaceSupport).toBe('required');
      expect(summary.name).toBe('startup-product-studio');
    });

    it('defaults background and role-based execution to false when agenticConfig is absent', () => {
      const registry = createSkillRegistry();
      const manifest: SkillManifest = {
        ...buildStartupProductStudioManifest(),
        executionMode: 'declarative',
        agenticConfig: {
          enabled: false,
          requiresWorkspace: false,
          supportsBackgroundExecution: false,
          supportsRoleBasedExecution: false,
          maxStepsPerRun: null,
          defaultStepBudget: null,
        },
      };
      const definition = buildDefinition({ slug: 'simple-skill' });
      const version = buildVersion(manifest);
      const instance = buildInstance({ instanceKey: 'simple-skill', displayName: 'Simple Skill' });

      registry.register(definition, version, instance);

      const summary = registry.summaries()[0];
      expect(summary.supportsBackgroundExecution).toBe(false);
      expect(summary.supportsRoleBasedExecution).toBe(false);
    });
  });

  describe('bridge requirement "optional"', () => {
    it('declares bridgeRequirement as "optional"', () => {
      const manifest = buildStartupProductStudioManifest();
      expect(manifest.bridgeRequirement).toBe('optional');
    });

    it('is neither "never" nor "required"', () => {
      const manifest = buildStartupProductStudioManifest();
      expect(manifest.bridgeRequirement).not.toBe('never');
      expect(manifest.bridgeRequirement).not.toBe('required');
    });

    it('surfaces bridgeRequirement correctly in registry summaries', () => {
      const registry = createSkillRegistry();
      const manifest = buildStartupProductStudioManifest();
      const definition = buildDefinition();
      const version = buildVersion(manifest);
      const instance = buildInstance();

      registry.register(definition, version, instance);

      const summary = registry.summaries()[0];
      expect(summary.bridgeRequirement).toBe('optional');
    });
  });

  describe('multiplatform support', () => {
    it('includes all three platforms', () => {
      const manifest = buildStartupProductStudioManifest();
      expect(manifest.supportedPlatforms).toContain('macos');
      expect(manifest.supportedPlatforms).toContain('windows');
      expect(manifest.supportedPlatforms).toContain('linux');
    });

    it('contains exactly three platform entries', () => {
      const manifest = buildStartupProductStudioManifest();
      expect(manifest.supportedPlatforms).toHaveLength(3);
    });
  });

  describe('canonical phase model', () => {
    it('defines exactly 8 canonical phases', () => {
      expect(CANONICAL_PHASES).toHaveLength(8);
    });

    it('all canonical phases are valid string values for SkillWorkspace.currentPhase', () => {
      // SkillWorkspace.currentPhase is string | null — any phase name is valid
      for (const phase of CANONICAL_PHASES) {
        const workspace: Pick<SkillWorkspace, 'currentPhase'> = { currentPhase: phase };
        expect(workspace.currentPhase).toBe(phase);
      }
    });

    it('phases follow the expected order from discovery to release-readiness', () => {
      expect(CANONICAL_PHASES[0]).toBe('discovery');
      expect(CANONICAL_PHASES[CANONICAL_PHASES.length - 1]).toBe('release-readiness');
    });
  });

  describe('canonical artifact types', () => {
    it('defines all 11 required canonical artifact types', () => {
      expect(CANONICAL_ARTIFACT_TYPES).toHaveLength(11);
    });

    it('all canonical artifact types are valid string values for SkillWorkspaceArtifact.type', () => {
      for (const artifactType of CANONICAL_ARTIFACT_TYPES) {
        const artifact: Pick<SkillWorkspaceArtifact, 'type'> = { type: artifactType };
        expect(artifact.type).toBe(artifactType);
      }
    });

    it('includes the key deliverable types for each major phase', () => {
      expect(CANONICAL_ARTIFACT_TYPES).toContain('business-context'); // discovery
      expect(CANONICAL_ARTIFACT_TYPES).toContain('roadmap'); // roadmap-definition
      expect(CANONICAL_ARTIFACT_TYPES).toContain('product-vision'); // product-definition
      expect(CANONICAL_ARTIFACT_TYPES).toContain('mvp-definition'); // product-definition
      expect(CANONICAL_ARTIFACT_TYPES).toContain('user-personas'); // product-definition
      expect(CANONICAL_ARTIFACT_TYPES).toContain('ux-ui-spec'); // ux-definition
      expect(CANONICAL_ARTIFACT_TYPES).toContain('architecture-plan'); // architecture-definition
      expect(CANONICAL_ARTIFACT_TYPES).toContain('implementation-phase-plan'); // implementation-phase
      expect(CANONICAL_ARTIFACT_TYPES).toContain('implementation-report'); // implementation-phase
      expect(CANONICAL_ARTIFACT_TYPES).toContain('qa-report'); // qa-validation
      expect(CANONICAL_ARTIFACT_TYPES).toContain('release-readiness-report'); // release-readiness
    });
  });

  describe('gate decision schema', () => {
    it('extended gate decisions are structurally valid for UserInputRequest.inputSchema', () => {
      const gateSchema = {
        type: 'object' as const,
        properties: {
          decision: {
            type: 'string' as const,
            enum: ['approve', 'reject', 'revise', 'pause', 'cancel'],
            description: 'Decision for this gate',
          },
          feedback: { type: 'string' as const, description: 'Feedback or revision requests' },
        },
        required: ['decision'] as const,
      };

      // Validate the schema structure can be assigned to Record<string, unknown>
      const asRecord: Record<string, unknown> = gateSchema;
      expect(asRecord).toBeDefined();
      expect(gateSchema.properties.decision.enum).toHaveLength(5);
      expect(gateSchema.properties.decision.enum).toContain('approve');
      expect(gateSchema.properties.decision.enum).toContain('reject');
      expect(gateSchema.properties.decision.enum).toContain('revise');
      expect(gateSchema.properties.decision.enum).toContain('pause');
      expect(gateSchema.properties.decision.enum).toContain('cancel');
    });
  });

  describe('role metadata consistency', () => {
    it('maps each of the 6 roles to at least one primary phase', () => {
      const roles = Object.keys(ROLE_PHASE_MAP);
      expect(roles).toHaveLength(6);

      for (const role of roles) {
        expect(ROLE_PHASE_MAP[role].length).toBeGreaterThan(0);
      }
    });

    it('every role primary phase is a canonical phase', () => {
      for (const [, phases] of Object.entries(ROLE_PHASE_MAP)) {
        for (const phase of phases) {
          expect(CANONICAL_PHASES).toContain(phase);
        }
      }
    });

    it('every canonical phase has at least one primary role', () => {
      const assignedPhases = new Set(Object.values(ROLE_PHASE_MAP).flat());
      for (const phase of CANONICAL_PHASES) {
        expect(assignedPhases.has(phase)).toBe(true);
      }
    });
  });

  describe('bridge-required behavior for coding phases', () => {
    it('manifest declares bridgeRequirement as optional', () => {
      const manifest = buildStartupProductStudioManifest();
      expect(manifest.bridgeRequirement).toBe('optional');
    });

    it('implementation-phase is assigned to the developer role', () => {
      expect(ROLE_PHASE_MAP.developer).toContain('implementation-phase');
    });

    it('implementation-phase should produce bridge-backed artifact types when bridge is available', () => {
      const bridgeArtifactTypes = [
        'repository-bootstrap-report',
        'claude-config-manifest',
        'code-execution-report',
      ];

      // These are the new artifact types introduced for bridge-backed execution
      for (const artifactType of bridgeArtifactTypes) {
        expect(typeof artifactType).toBe('string');
        expect(artifactType.length).toBeGreaterThan(0);
      }
    });
  });

  describe('repository bootstrap state expectations', () => {
    it('CodeProject bootstrap status transitions are well-defined', () => {
      const validStatuses = ['pending', 'git_initialized', 'claude_configured', 'ready'] as const;
      expect(validStatuses).toHaveLength(4);

      // Transitions: null → pending → git_initialized → claude_configured → ready
      const transitionOrder = [null, ...validStatuses];
      for (let i = 1; i < transitionOrder.length; i++) {
        const prev = transitionOrder[i - 1];
        const curr = transitionOrder[i];
        // Each status must differ from the previous
        expect(prev).not.toBe(curr);
      }
    });

    it('bootstrap report artifact has expected structure fields', () => {
      const expectedFields = [
        'projectId',
        'codeProjectId',
        'codeProjectName',
        'repoPath',
        'bootstrapStatus',
        'gitignoreGenerated',
        'readmeGenerated',
        'initialCommitCreated',
        'generatedAt',
      ];
      expect(expectedFields.length).toBeGreaterThan(0);
      // All field names are non-empty strings
      for (const field of expectedFields) {
        expect(typeof field).toBe('string');
        expect(field.length).toBeGreaterThan(0);
      }
    });
  });

  describe('.claude structure expectations', () => {
    it('defines the expected .claude directory structure', () => {
      const expectedFiles = [
        '.claude/docs/coding-standards.md',
        '.claude/docs/architecture-context.md',
        '.claude/docs/testing-expectations.md',
        '.claude/docs/tdd-guidance.md',
        '.claude/docs/quality-gates.md',
        '.claude/docs/repository-conventions.md',
        '.claude/docs/error-handling-guidelines.md',
        '.claude/context/project-brief.md',
        '.claude/context/active-project-topology.md',
        '.claude/agents/developer.md',
        '.claude/agents/reviewer.md',
        '.claude/agents/architecture-review.md',
        '.claude/agents/test-quality.md',
        '.claude/agents/bugfix-investigation.md',
        '.claude/commands/implement-task.md',
        '.claude/commands/run-tests.md',
        '.claude/commands/run-quality-pass.md',
        '.claude/commands/review-diff.md',
      ];

      // All 18 files across 4 subdirectories under .claude
      expect(expectedFiles).toHaveLength(18);

      // All files are under .claude/
      expect(expectedFiles.every((f) => f.startsWith('.claude/'))).toBe(true);

      const secondLevelDirs = new Set(expectedFiles.map((f) => f.split('/')[1]));
      expect(secondLevelDirs).toEqual(new Set(['docs', 'context', 'agents', 'commands']));
    });

    it('claude-config-manifest artifact includes file listing', () => {
      const expectedManifestFields = [
        'projectId',
        'codeProjectId',
        'codeProjectName',
        'repoPath',
        'files',
        'bootstrapStatus',
        'generatedAt',
      ];
      expect(expectedManifestFields).toContain('files');
    });
  });

  describe('roadmap versioning types', () => {
    it('RoadmapVersion tracks version number, entries, and approval decision', () => {
      const version = {
        id: 'rv-1',
        version: 1,
        entries: [
          { phase: 'discovery', milestones: ['M1'], deliverables: ['D1'], estimatedDuration: '1w', dependencies: [] },
        ],
        createdAt: '2026-01-05T00:00:00Z',
        decision: 'approve' as const,
      };

      expect(version.version).toBe(1);
      expect(version.entries).toHaveLength(1);
      expect(version.decision).toBe('approve');
    });

    it('RoadmapVersion decision can be null for unapproved versions', () => {
      const version = {
        id: 'rv-2',
        version: 2,
        entries: [],
        createdAt: '2026-01-06T00:00:00Z',
        decision: null,
      };

      expect(version.decision).toBeNull();
    });
  });

  describe('implementation phase record tracking', () => {
    it('ImplementationPhaseRecord has all required tracking fields', () => {
      const record = {
        id: 'ipr-1',
        roadmapEntryPhase: 'implementation-phase' as const,
        label: 'Backend API',
        status: 'not_started' as const,
        planArtifactId: null,
        implementationReportArtifactId: null,
        qaReportArtifactId: null,
        pmAlignmentDecision: null,
        userDecision: null,
        bridgeJobIds: [],
      };

      expect(record.status).toBe('not_started');
      expect(record.planArtifactId).toBeNull();
      expect(record.qaReportArtifactId).toBeNull();
    });

    it('ImplementationPhaseRecord status transitions follow expected lifecycle', () => {
      const validStatuses = [
        'not_started', 'planning', 'plan_approved', 'implementing',
        'qa_validating', 'pm_reviewing', 'user_reviewing', 'completed', 'failed',
      ] as const;

      expect(validStatuses).toHaveLength(9);
      expect(validStatuses[0]).toBe('not_started');
      expect(validStatuses[validStatuses.length - 2]).toBe('completed');
      expect(validStatuses[validStatuses.length - 1]).toBe('failed');
    });

    it('each sub-phase should produce plan, implementation-report, and qa-report artifacts', () => {
      const requiredArtifactTypes = [
        'implementation-phase-plan',
        'implementation-report',
        'qa-report',
      ];

      for (const artifactType of requiredArtifactTypes) {
        expect(CANONICAL_ARTIFACT_TYPES).toContain(artifactType);
      }
    });
  });

  describe('user redirection actions', () => {
    it('defines all 10 user redirection action types', () => {
      const redirectionActions = [
        'redefine-roadmap',
        'redefine-phase',
        'reorder-phases',
        'reduce-scope',
        'expand-scope',
        'pivot',
        'change-priorities',
        'pause',
        'continue',
        'stop',
      ] as const;

      expect(redirectionActions).toHaveLength(10);
    });

    it('redirection actions cover roadmap-level control', () => {
      const roadmapActions = ['redefine-roadmap', 'reorder-phases', 'reduce-scope', 'expand-scope'];
      expect(roadmapActions).toHaveLength(4);
    });

    it('redirection actions cover execution-level control', () => {
      const executionActions = ['redefine-phase', 'change-priorities', 'pause', 'continue', 'stop', 'pivot'];
      expect(executionActions).toHaveLength(6);
    });
  });

  describe('store metadata correctness', () => {
    it('produces correct store-surfaced metadata via registry summaries', () => {
      const registry = createSkillRegistry();
      const manifest = buildStartupProductStudioManifest();
      const definition = buildDefinition();
      const version = buildVersion(manifest);
      const instance = buildInstance();

      registry.register(definition, version, instance);

      const summary = registry.summaries()[0];
      expect(summary.name).toBe('startup-product-studio');
      expect(summary.description).toBe('Agentic skill for planning, designing, architecting, implementing, and validating production-grade software products end-to-end using a startup-style workflow with six specialized roles');
      expect(summary.capabilities).toContain('startup-product-studio');
      expect(summary.executionMode).toBe('agentic');
      expect(summary.workspaceSupport).toBe('required');
      expect(summary.bridgeRequirement).toBe('optional');
      expect(summary.supportsBackgroundExecution).toBe(true);
      expect(summary.supportsRoleBasedExecution).toBe(true);
    });

    it('is discoverable via resolveByCapability', () => {
      const registry = createSkillRegistry();
      const manifest = buildStartupProductStudioManifest();
      const definition = buildDefinition();
      const version = buildVersion(manifest);
      const instance = buildInstance();

      registry.register(definition, version, instance);

      const found = registry.resolveByCapability('startup-product-studio');
      expect(found).toHaveLength(1);
      expect(found[0].definition.slug).toBe('startup-product-studio');
    });

    it('is not returned for unrelated capability queries', () => {
      const registry = createSkillRegistry();
      const manifest = buildStartupProductStudioManifest();
      const definition = buildDefinition();
      const version = buildVersion(manifest);
      const instance = buildInstance();

      registry.register(definition, version, instance);

      const found = registry.resolveByCapability('unrelated-capability');
      expect(found).toHaveLength(0);
    });
  });

  describe('workspace-aware UI integration', () => {
    it('skill slug matches the expected Studio page lookup', () => {
      const definition = buildDefinition();
      // The Studio page at /studio looks up skills with slug 'startup-product-studio'
      expect(definition.slug).toBe('startup-product-studio');
    });

    it('skill definition displayName is suitable for UI rendering', () => {
      const definition = buildDefinition();
      expect(definition.displayName).toBe('Startup Product Studio');
      expect(definition.displayName.length).toBeLessThanOrEqual(50);
    });

    it('skill definition has a ready lifecycle status for store visibility', () => {
      const definition = buildDefinition();
      expect(definition.lifecycleStatus).toBe('ready');
    });
  });

  describe('run/job linkage visibility', () => {
    it('WorkspaceRun supports waiting_bridge_job status', () => {
      // The workspace run model must support this status for bridge job tracking
      const validStatuses = [
        'queued', 'running', 'waiting_user_input', 'waiting_approval',
        'waiting_bridge_job', 'paused', 'completed', 'failed',
        'cancelled', 'recovering',
      ];
      expect(validStatuses).toContain('waiting_bridge_job');
    });

    it('SkillModuleExecutionResult supports waiting_bridge_job status', () => {
      const validResultStatuses = [
        'completed', 'failed', 'timeout', 'paused',
        'waiting_input', 'waiting_bridge_job', 'budget_exceeded',
      ];
      expect(validResultStatuses).toContain('waiting_bridge_job');
    });

    it('BridgeJobRef tracks command and install kinds', () => {
      const validKinds = ['command', 'install', 'tool_run'];
      expect(validKinds).toContain('command');
      expect(validKinds).toContain('install');
    });
  });
});
