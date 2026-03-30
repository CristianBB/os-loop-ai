import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type {
  AgentProfile,
  IdentityDefinition,
  SoulDefinition,
  UserModel,
  PolicySet,
  AgentDocumentType,
} from '@/types';
import type { AgentDocumentRepository } from '@/lib/db/repositories/interfaces';
import { getDocumentByType, updateDocument } from '@/lib/agent/services/agent-document-service';

export interface AgentDocumentStoreDeps {
  agentDocumentRepo: AgentDocumentRepository;
}

export interface AgentDocumentStoreState {
  profile: AgentProfile | null;
  identity: IdentityDefinition | null;
  soul: SoulDefinition | null;
  userModel: UserModel | null;
  policySet: PolicySet | null;
  loading: boolean;
  saving: boolean;
  error: string | null;

  loadAll: () => Promise<void>;
  updateProfile: (patch: Partial<Pick<AgentProfile, 'name' | 'bio' | 'avatarUrl' | 'displayPreferences'>>) => Promise<void>;
  updateIdentity: (patch: Partial<Pick<IdentityDefinition, 'traits' | 'roleDefinition' | 'behavioralAnchors'>>) => Promise<void>;
  updateSoul: (patch: Partial<Pick<SoulDefinition, 'principles' | 'values' | 'ethicalBoundaries' | 'toneGuidelines' | 'personalityConstraints'>>) => Promise<void>;
  updateUserModel: (patch: Partial<Pick<UserModel, 'preferences' | 'context' | 'communicationPatterns' | 'expertiseAreas'>>) => Promise<void>;
  updatePolicySet: (patch: Partial<Pick<PolicySet, 'memoryAcceptanceThresholds' | 'toolApprovalRequirements' | 'dataSensitivityClassifications' | 'autonomyLimits'>>) => Promise<void>;
}

export function createAgentDocumentStore(deps: AgentDocumentStoreDeps): StoreApi<AgentDocumentStoreState> {
  const { agentDocumentRepo } = deps;

  return createStore<AgentDocumentStoreState>((set, get) => ({
    profile: null,
    identity: null,
    soul: null,
    userModel: null,
    policySet: null,
    loading: false,
    saving: false,
    error: null,

    async loadAll() {
      set({ loading: true, error: null });
      const [profile, identity, soul, userModel, policySet] = await Promise.all([
        getDocumentByType<AgentProfile>(agentDocumentRepo, 'agent_profile'),
        getDocumentByType<IdentityDefinition>(agentDocumentRepo, 'identity_definition'),
        getDocumentByType<SoulDefinition>(agentDocumentRepo, 'soul_definition'),
        getDocumentByType<UserModel>(agentDocumentRepo, 'user_model'),
        getDocumentByType<PolicySet>(agentDocumentRepo, 'policy_set'),
      ]);
      set({ profile, identity, soul, userModel, policySet, loading: false });
    },

    async updateProfile(patch) {
      const doc = get().profile;
      if (!doc) return;
      set({ saving: true, error: null });
      try {
        const updated = await updateDocument(agentDocumentRepo, doc.id, patch);
        set({ profile: updated as AgentProfile, saving: false });
      } catch (err) {
        set({ saving: false, error: err instanceof Error ? err.message : String(err) });
      }
    },

    async updateIdentity(patch) {
      const doc = get().identity;
      if (!doc) return;
      set({ saving: true, error: null });
      try {
        const updated = await updateDocument(agentDocumentRepo, doc.id, patch);
        set({ identity: updated as IdentityDefinition, saving: false });
      } catch (err) {
        set({ saving: false, error: err instanceof Error ? err.message : String(err) });
      }
    },

    async updateSoul(patch) {
      const doc = get().soul;
      if (!doc) return;
      set({ saving: true, error: null });
      try {
        const updated = await updateDocument(agentDocumentRepo, doc.id, patch);
        set({ soul: updated as SoulDefinition, saving: false });
      } catch (err) {
        set({ saving: false, error: err instanceof Error ? err.message : String(err) });
      }
    },

    async updateUserModel(patch) {
      const doc = get().userModel;
      if (!doc) return;
      set({ saving: true, error: null });
      try {
        const updated = await updateDocument(agentDocumentRepo, doc.id, patch);
        set({ userModel: updated as UserModel, saving: false });
      } catch (err) {
        set({ saving: false, error: err instanceof Error ? err.message : String(err) });
      }
    },

    async updatePolicySet(patch) {
      const doc = get().policySet;
      if (!doc) return;
      set({ saving: true, error: null });
      try {
        const updated = await updateDocument(agentDocumentRepo, doc.id, patch);
        set({ policySet: updated as PolicySet, saving: false });
      } catch (err) {
        set({ saving: false, error: err instanceof Error ? err.message : String(err) });
      }
    },
  }));
}
