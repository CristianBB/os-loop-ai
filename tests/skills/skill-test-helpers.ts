import type {
  UUIDv7,
  IsoDateString,
  SkillDraft,
  SkillPackage,
  SkillManifest,
  SkillStep,
  SkillStepType,
  SkillAuthorshipMeta,
  SkillSourceType,
  SkillLifecycleState,
} from '@/types';

let idCounter = 0;

export function makeSkillId(): UUIDv7 {
  return `01942e8f-9000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
}

export function resetSkillIdCounter(): void {
  idCounter = 0;
}

export const skillTs = '2025-06-01T12:00:00.000Z' as IsoDateString;
export const skillTs2 = '2025-06-02T12:00:00.000Z' as IsoDateString;

export function makeSkillManifest(overrides: Partial<SkillManifest> = {}): SkillManifest {
  return {
    capabilities: ['test-capability'],
    requiredBindings: [],
    permissions: [],
    inputSchema: { type: 'object', properties: {}, required: [] },
    outputSchema: { type: 'object', properties: { result: { type: 'string' } }, required: ['result'] },
    compatibilityRequirements: [],
    ...overrides,
  };
}

export function makeSkillStep(type: SkillStepType = 'return', overrides: Record<string, unknown> = {}): SkillStep {
  switch (type) {
    case 'tool_call':
      return { type: 'tool_call', toolId: 'test-tool-1', args: {}, ...overrides } as SkillStep;
    case 'llm_call':
      return { type: 'llm_call', prompt: 'Test prompt', model: null, temperature: null, ...overrides } as SkillStep;
    case 'condition':
      return {
        type: 'condition',
        expression: '$lastResult',
        ifTrue: [{ type: 'return', value: 'yes' }],
        ifFalse: [{ type: 'return', value: 'no' }],
        ...overrides,
      } as SkillStep;
    case 'loop':
      return {
        type: 'loop',
        collection: '$items',
        itemVar: '$item',
        body: [{ type: 'return', value: '$item' }],
        maxIterations: 100,
        ...overrides,
      } as SkillStep;
    case 'invoke_skill':
      return { type: 'invoke_skill', skillId: 'nested-skill-1', args: {}, ...overrides } as SkillStep;
    case 'return':
    default:
      return { type: 'return', value: 'done', ...overrides } as SkillStep;
  }
}

export function makeSkillDraft(overrides: Partial<SkillDraft> = {}): SkillDraft {
  return {
    id: makeSkillId(),
    name: 'test-skill',
    description: 'A test skill',
    version: '0.1.0',
    sourceType: 'local' as SkillSourceType,
    author: 'test-user',
    authorship: { origin: 'user' } as SkillAuthorshipMeta,
    steps: [{ type: 'return', value: 'done' }],
    manifest: makeSkillManifest(),
    configSchema: null,
    runtimeDependencies: [],
    requiredTools: [],
    docs: null,
    forkedFrom: null,
    createdAt: skillTs,
    updatedAt: skillTs,
    ...overrides,
  };
}

export function makeSkillPackage(overrides: Partial<SkillPackage> = {}): SkillPackage {
  return {
    id: makeSkillId(),
    name: 'test-skill',
    description: 'A test skill',
    version: '1.0.0',
    sourceType: 'local' as SkillSourceType,
    lifecycleState: 'installed' as SkillLifecycleState,
    sourceRepositoryUrl: null,
    author: 'test-user',
    authorship: { origin: 'user' } as SkillAuthorshipMeta,
    manifest: makeSkillManifest(),
    steps: [{ type: 'return', value: 'done' }],
    config: null,
    configSchema: null,
    runtimeDependencies: [],
    requiredTools: [],
    docs: null,
    trustMetadata: null,
    installedAt: skillTs,
    createdAt: skillTs,
    updatedAt: skillTs,
    ...overrides,
  };
}

export interface CreateDraftInput {
  name: string;
  description: string;
  steps: SkillStep[];
  manifest?: Partial<SkillManifest>;
  authorship: SkillAuthorshipMeta;
  author: string;
}

export function makeCreateDraftInput(overrides: Partial<CreateDraftInput> = {}): CreateDraftInput {
  return {
    name: 'new-skill',
    description: 'A new skill',
    steps: [{ type: 'return', value: 'done' }],
    manifest: makeSkillManifest(),
    authorship: { origin: 'user' },
    author: 'test-user',
    ...overrides,
  };
}
