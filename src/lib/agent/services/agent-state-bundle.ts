import type {
  AgentProfile,
  IdentityDefinition,
  SoulDefinition,
  UserModel,
  PolicySet,
  AgentSettings,
  BootDefinition,
  BootstrapDefinition,
} from '@/types';
import type { AgentDocumentRepository } from '@/lib/db/repositories/interfaces';
import type { AgentStateBundle } from '../types';

export async function loadAgentStateBundle(
  repo: AgentDocumentRepository,
): Promise<AgentStateBundle> {
  const docs = await repo.getAll();

  const bundle: AgentStateBundle = {
    profile: null,
    identity: null,
    soul: null,
    userModel: null,
    policySet: null,
    settings: null,
    bootDefinition: null,
    bootstrapDefinition: null,
  };

  for (const doc of docs) {
    switch (doc.documentType) {
      case 'agent_profile':
        bundle.profile = doc as AgentProfile;
        break;
      case 'identity_definition':
        bundle.identity = doc as IdentityDefinition;
        break;
      case 'soul_definition':
        bundle.soul = doc as SoulDefinition;
        break;
      case 'user_model':
        bundle.userModel = doc as UserModel;
        break;
      case 'policy_set':
        bundle.policySet = doc as PolicySet;
        break;
      case 'agent_settings':
        bundle.settings = doc as AgentSettings;
        break;
      case 'boot_definition':
        bundle.bootDefinition = doc as BootDefinition;
        break;
      case 'bootstrap_definition':
        bundle.bootstrapDefinition = doc as BootstrapDefinition;
        break;
    }
  }

  return bundle;
}
