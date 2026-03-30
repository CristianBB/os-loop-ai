import type { IsoDateString, UUIDv7, Timestamped, Versioned } from './common';
import type { SyncPreferences } from './sync';
import type { BridgeCapabilityPreferences } from './bridge';
import type {
  FilesystemPolicyConfig,
  McpClientPolicyConfig,
  McpServerPolicyConfig,
  SchedulerPolicyConfig,
  SystemToolsPolicyConfig,
  SkillPolicyOverride,
} from '@/lib/policy/types';

export type AgentDocumentType =
  | 'agent_profile'
  | 'identity_definition'
  | 'soul_definition'
  | 'user_model'
  | 'policy_set'
  | 'agent_settings'
  | 'boot_definition'
  | 'bootstrap_definition';

export interface AgentProfile extends Timestamped, Versioned {
  readonly id: UUIDv7;
  readonly documentType: 'agent_profile';
  name: string;
  avatarUrl: string | null;
  bio: string | null;
  displayPreferences: Record<string, unknown> | null;
}

export interface IdentityDefinition extends Timestamped, Versioned {
  readonly id: UUIDv7;
  readonly documentType: 'identity_definition';
  traits: string[];
  roleDefinition: string;
  behavioralAnchors: string[];
}

export interface SoulDefinition extends Timestamped, Versioned {
  readonly id: UUIDv7;
  readonly documentType: 'soul_definition';
  principles: string[];
  values: string[];
  ethicalBoundaries: string[];
  toneGuidelines: string[];
  personalityConstraints: string[];
}

export interface UserModel extends Timestamped, Versioned {
  readonly id: UUIDv7;
  readonly documentType: 'user_model';
  preferences: Record<string, unknown>;
  context: Record<string, unknown>;
  communicationPatterns: string[];
  expertiseAreas: string[];
}

export interface PolicySet extends Timestamped, Versioned {
  readonly id: UUIDv7;
  readonly documentType: 'policy_set';
  memoryAcceptanceThresholds: Record<string, number>;
  toolApprovalRequirements: Record<string, unknown>;
  dataSensitivityClassifications: Record<string, string>;
  autonomyLimits: Record<string, unknown>;
  mcpServerAllowlist?: Record<string, string[]>;
  mcpToolApprovalRequirements?: Record<string, boolean>;
  filesystemPolicy?: FilesystemPolicyConfig;
  mcpClientPolicy?: McpClientPolicyConfig;
  mcpServerPolicy?: McpServerPolicyConfig;
  schedulerPolicy?: SchedulerPolicyConfig;
  systemToolsPolicy?: SystemToolsPolicyConfig;
  skillPolicyOverrides?: Record<string, SkillPolicyOverride>;
}

export type WakeLockPreference = 'ask_every_time' | 'allow_agent' | 'never';

export interface AgentSettings extends Timestamped, Versioned {
  readonly id: UUIDv7;
  readonly documentType: 'agent_settings';
  defaultProvider: string;
  model: string;
  temperature: number;
  maxTokens: number;
  voiceSettings: Record<string, unknown> | null;
  compactionThresholds: {
    maxTurns: number;
    maxTokenBudget: number;
    preserveRecentTurns: number;
  };
  defaultModelPerProvider: Record<string, string>;
  preferredLanguage: string;
  memoryRetrievalLimits: {
    maxResults: number;
    minRelevanceScore: number;
  };
  syncPreferences: SyncPreferences;
  marketplacePreferences: {
    autoUpdateInstalled: boolean;
    allowPrerelease: boolean;
  };
  wakeLockPreference: WakeLockPreference;
  bridgeCapabilityPreferences: BridgeCapabilityPreferences;
  bridgePort: number;
  bridgeConfiguredByUser: boolean;
  bridgeAutoReconnect: boolean;
}

export interface BootDefinition extends Timestamped, Versioned {
  readonly id: UUIDv7;
  readonly documentType: 'boot_definition';
  systemPromptPreamble: string;
  mandatoryContextInjection: string[];
  startupBehaviors: string[];
}

export interface BootstrapDefinition extends Timestamped, Versioned {
  readonly id: UUIDv7;
  readonly documentType: 'bootstrap_definition';
  onboardingFlow: Record<string, unknown>;
  initialDocumentPopulation: Record<string, unknown>;
  defaultSkillInstallation: string[];
  completed: boolean;
  completedAt: IsoDateString | null;
  coreTemplateVersion: number;
}

export type AgentDocument =
  | AgentProfile
  | IdentityDefinition
  | SoulDefinition
  | UserModel
  | PolicySet
  | AgentSettings
  | BootDefinition
  | BootstrapDefinition;
