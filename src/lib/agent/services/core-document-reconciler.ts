import type {
  AgentDocument,
  AgentDocumentType,
  AgentProfile,
  IdentityDefinition,
  SoulDefinition,
  PolicySet,
  AgentSettings,
  BootDefinition,
  BootstrapDefinition,
  IsoDateString,
  UUIDv7,
} from '@/types';
import type { AgentDocumentRepository } from '@/lib/db/repositories/interfaces';
import { CORE_TEMPLATE_VERSION } from '../defaults/core-template-version';
import { createDefaultBootstrapDocuments } from '../defaults/default-bootstrap-definition';
import { getDocumentByType, updateDocument } from './agent-document-service';
import {
  mergeAgentProfile,
  mergeIdentityDefinition,
  mergeSoulDefinition,
  mergePolicySet,
  mergeAgentSettings,
  mergeBootDefinition,
  mergeBootstrapDefinition,
} from './core-merge-rules';

export interface ReconcileResult {
  reconciled: boolean;
  fromVersion: number;
  toVersion: number;
  updatedDocuments: AgentDocumentType[];
}

type MergeEntry = {
  type: AgentDocumentType;
  merge: (stored: AgentDocument, defaults: AgentDocument) => Partial<AgentDocument> | null;
};

const MERGE_TABLE: MergeEntry[] = [
  { type: 'agent_profile', merge: (s, d) => mergeAgentProfile(s as AgentProfile, d as AgentProfile) },
  { type: 'identity_definition', merge: (s, d) => mergeIdentityDefinition(s as IdentityDefinition, d as IdentityDefinition) },
  { type: 'soul_definition', merge: (s, d) => mergeSoulDefinition(s as SoulDefinition, d as SoulDefinition) },
  // user_model intentionally excluded — entirely user-managed
  { type: 'policy_set', merge: (s, d) => mergePolicySet(s as PolicySet, d as PolicySet) },
  { type: 'agent_settings', merge: (s, d) => mergeAgentSettings(s as AgentSettings, d as AgentSettings) },
  { type: 'boot_definition', merge: (s, d) => mergeBootDefinition(s as BootDefinition, d as BootDefinition) },
  { type: 'bootstrap_definition', merge: (s, d) => mergeBootstrapDefinition(s as BootstrapDefinition, d as BootstrapDefinition) },
];

let dummyCounter = 0;
const dummyIdGen = (): UUIDv7 =>
  `00000000-0000-7000-8000-${String(++dummyCounter).padStart(12, '0')}` as UUIDv7;
const dummyTsGen = (): IsoDateString => '1970-01-01T00:00:00.000Z' as IsoDateString;

function getDefaultsByType(): Map<AgentDocumentType, AgentDocument> {
  dummyCounter = 0;
  const docs = createDefaultBootstrapDocuments(dummyIdGen, dummyTsGen);
  const map = new Map<AgentDocumentType, AgentDocument>();
  for (const doc of docs) {
    map.set(doc.documentType, doc);
  }
  return map;
}

export async function reconcileCoreDocuments(
  repo: AgentDocumentRepository,
): Promise<ReconcileResult> {
  const bootstrap = await getDocumentByType<BootstrapDefinition>(repo, 'bootstrap_definition');
  if (!bootstrap) {
    return { reconciled: false, fromVersion: 0, toVersion: 0, updatedDocuments: [] };
  }

  const storedVersion = (bootstrap as unknown as Record<string, unknown>).coreTemplateVersion as number | undefined ?? 0;
  if (storedVersion >= CORE_TEMPLATE_VERSION) {
    return {
      reconciled: false,
      fromVersion: storedVersion,
      toVersion: storedVersion,
      updatedDocuments: [],
    };
  }

  const defaultsByType = getDefaultsByType();
  const updatedDocuments: AgentDocumentType[] = [];

  for (const { type, merge } of MERGE_TABLE) {
    const stored = await getDocumentByType(repo, type);
    const defaults = defaultsByType.get(type);
    if (!stored || !defaults) continue;

    const patch = merge(stored, defaults);
    if (patch) {
      await updateDocument(repo, stored.id, patch);
      updatedDocuments.push(type);
    }
  }

  // Stamp the new core template version
  await updateDocument(repo, bootstrap.id, {
    coreTemplateVersion: CORE_TEMPLATE_VERSION,
  } as Partial<BootstrapDefinition>);
  if (!updatedDocuments.includes('bootstrap_definition')) {
    updatedDocuments.push('bootstrap_definition');
  }

  return {
    reconciled: true,
    fromVersion: storedVersion,
    toVersion: CORE_TEMPLATE_VERSION,
    updatedDocuments,
  };
}
