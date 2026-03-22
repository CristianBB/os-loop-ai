import React from 'react';
import type { UUIDv7, IsoDateString } from '@/types';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { createSkillRegistry } from '@/lib/skills/skill-registry';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import { createSkillStore, type SkillStoreDeps } from '@/stores/skill-store';
import { SkillStoreContext } from '@/stores/skill-store-context';
import {
  createInMemorySkillDraftRepo,
  createInMemorySkillPackageRepo,
  createInMemoryInstalledSkillRepo,
  createInMemorySkillUpdateRecordRepo,
  createInMemoryMarketplaceCachedMetaRepo,
  createStubRemoteAdapter,
  type StubRemoteAdapterConfig,
} from '../marketplace/marketplace-test-helpers';

export {
  makeSkillId,
  resetSkillIdCounter,
  makeSkillDraft,
  makeSkillPackage,
  makeSkillManifest,
  makeSkillStep,
  makeCreateDraftInput,
  skillTs,
  skillTs2,
} from './skill-test-helpers';

export {
  createInMemorySkillDraftRepo,
  createInMemorySkillPackageRepo,
  createInMemoryInstalledSkillRepo,
  createInMemorySkillUpdateRecordRepo,
  createInMemoryMarketplaceCachedMetaRepo,
  createStubRemoteAdapter,
  makeMarketplaceSkillRef,
  makeMarketplaceSkillDetails,
  makeSkillExportPackage,
} from '../marketplace/marketplace-test-helpers';

let idCounter = 3000;
const idGen = () =>
  `01942e8f-b000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
const tsGen = () => new Date().toISOString() as IsoDateString;

export function resetStoreIdCounter(): void {
  idCounter = 3000;
}

export function createTestSkillStoreDeps(
  overrides: Partial<SkillStoreDeps> & { remoteAdapterConfig?: StubRemoteAdapterConfig } = {},
): SkillStoreDeps {
  const { remoteAdapterConfig, ...rest } = overrides;
  const eventBus = rest.eventBus ?? createRuntimeEventBus({ idGen, tsGen });

  return {
    draftRepo: createInMemorySkillDraftRepo(),
    packageRepo: createInMemorySkillPackageRepo(),
    installedSkillRepo: createInMemoryInstalledSkillRepo(),
    updateRecordRepo: createInMemorySkillUpdateRecordRepo(),
    cachedMetaRepo: createInMemoryMarketplaceCachedMetaRepo(),
    marketplaceRemoteAdapter: createStubRemoteAdapter(remoteAdapterConfig),
    skillRegistry: createSkillRegistry(),
    toolRegistry: createToolRegistry(),
    eventBus,
    idGen,
    tsGen,
    ...rest,
  };
}

export function SkillTestProviders({ children, deps }: { children: React.ReactNode; deps?: Partial<SkillStoreDeps> }) {
  const store = React.useMemo(() => createSkillStore(createTestSkillStoreDeps(deps)), [deps]);

  return React.createElement(
    SkillStoreContext.Provider,
    { value: store },
    children,
  );
}
