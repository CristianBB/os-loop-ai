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

export interface BootStep {
  name: string;
  order: number;
  execute: (context: BootContext) => Promise<void>;
}

export interface BootContext {
  agentDocumentRepo: AgentDocumentRepository;
}

export interface BootStepResult {
  stepName: string;
  status: 'completed' | 'failed';
  error?: string;
  durationMs: number;
}

export interface BootResult {
  status: 'completed' | 'partial' | 'failed';
  steps: BootStepResult[];
  totalDurationMs: number;
}

export interface AgentStateBundle {
  profile: AgentProfile | null;
  identity: IdentityDefinition | null;
  soul: SoulDefinition | null;
  userModel: UserModel | null;
  policySet: PolicySet | null;
  settings: AgentSettings | null;
  bootDefinition: BootDefinition | null;
  bootstrapDefinition: BootstrapDefinition | null;
}

export class DocumentNotFoundError extends Error {
  constructor(id: string) {
    super(`Agent document not found: ${id}`);
    this.name = 'DocumentNotFoundError';
  }
}
