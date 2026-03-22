import type { AgentDocumentType, PatchValidationResult, DocumentPatchRule } from '@/types';

const DEFAULT_PATCH_RULES: Record<AgentDocumentType, DocumentPatchRule> = {
  agent_profile: {
    documentType: 'agent_profile',
    allowedFields: ['name', 'bio', 'avatarUrl', 'displayPreferences'],
    forbiddenFields: [],
  },
  agent_settings: {
    documentType: 'agent_settings',
    allowedFields: [
      'temperature',
      'model',
      'defaultProvider',
      'maxTokens',
      'preferredLanguage',
      'uiPreferences',
      'compactionThresholds',
      'memoryRetrievalLimits',
      'defaultModelPerProvider',
      'marketplacePreferences',
      'voiceSettings',
    ],
    forbiddenFields: ['syncPreferences'],
  },
  user_model: {
    documentType: 'user_model',
    allowedFields: '*',
    forbiddenFields: [],
  },
  identity_definition: {
    documentType: 'identity_definition',
    allowedFields: ['traits', 'roleDefinition'],
    forbiddenFields: ['behavioralAnchors'],
  },
  soul_definition: {
    documentType: 'soul_definition',
    allowedFields: ['principles', 'values', 'toneGuidelines', 'personalityConstraints'],
    forbiddenFields: ['ethicalBoundaries'],
  },
  policy_set: {
    documentType: 'policy_set',
    allowedFields: [],
    forbiddenFields: ['*'],
  },
  boot_definition: {
    documentType: 'boot_definition',
    allowedFields: [],
    forbiddenFields: ['*'],
  },
  bootstrap_definition: {
    documentType: 'bootstrap_definition',
    allowedFields: [],
    forbiddenFields: ['*'],
  },
};

export function validateDocumentPatch(
  documentType: AgentDocumentType,
  patch: Record<string, unknown>,
  initiatedBy: 'agent' | 'user',
): PatchValidationResult {
  // User-initiated patches bypass validation
  if (initiatedBy === 'user') {
    return { valid: true, reason: '', forbiddenFields: [] };
  }

  const patchKeys = Object.keys(patch);

  // Empty patch is valid
  if (patchKeys.length === 0) {
    return { valid: true, reason: '', forbiddenFields: [] };
  }

  const rule = DEFAULT_PATCH_RULES[documentType];
  if (!rule) {
    return {
      valid: false,
      reason: `Unknown document type: ${documentType}`,
      forbiddenFields: patchKeys,
    };
  }

  // Check for forbidden fields
  const forbiddenFields: string[] = [];

  for (const key of patchKeys) {
    // Check explicit forbidden list
    if (rule.forbiddenFields.includes('*') || rule.forbiddenFields.includes(key)) {
      forbiddenFields.push(key);
      continue;
    }

    // Check allowed list (if not wildcard)
    if (rule.allowedFields !== '*' && !rule.allowedFields.includes(key)) {
      forbiddenFields.push(key);
    }
  }

  if (forbiddenFields.length > 0) {
    return {
      valid: false,
      reason: `Patch contains forbidden fields for ${documentType}: ${forbiddenFields.join(', ')}`,
      forbiddenFields,
    };
  }

  return { valid: true, reason: '', forbiddenFields: [] };
}
