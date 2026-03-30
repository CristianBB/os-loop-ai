import type { AgentSettings, SyncPreferences } from '@/types';
import { MODEL_CATALOG, type ProviderVendor } from '@/lib/providers/provider-config';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

const VALID_PROVIDERS: ReadonlySet<string> = new Set<ProviderVendor>(['openai', 'gemini', 'claude']);

const VENDOR_MODEL_PREFIXES: Record<ProviderVendor, string[]> = {
  openai: ['gpt-'],
  gemini: ['gemini-'],
  claude: ['claude-'],
};

export function validateProviderSelection(provider: string): ValidationResult {
  if (!provider || !VALID_PROVIDERS.has(provider)) {
    return { valid: false, errors: [`Invalid provider: "${provider}". Must be one of: openai, gemini, claude`] };
  }
  return { valid: true, errors: [] };
}

export function validateModelForProvider(provider: string, model: string): ValidationResult {
  const errors: string[] = [];

  if (!VALID_PROVIDERS.has(provider)) {
    errors.push(`Invalid provider: "${provider}"`);
    return { valid: false, errors };
  }

  const catalogEntry = MODEL_CATALOG[model];
  if (!catalogEntry) {
    errors.push(`Unknown model: "${model}"`);
    return { valid: false, errors };
  }

  const prefixes = VENDOR_MODEL_PREFIXES[provider as ProviderVendor];
  const belongsToVendor = prefixes.some((prefix) => model.startsWith(prefix));
  if (!belongsToVendor) {
    errors.push(`Model "${model}" does not belong to provider "${provider}"`);
    return { valid: false, errors };
  }

  return { valid: true, errors: [] };
}

export function validateCompactionThresholds(thresholds: {
  maxTurns: number;
  maxTokenBudget: number;
  preserveRecentTurns: number;
}): ValidationResult {
  const errors: string[] = [];

  if (thresholds.maxTurns < 1) {
    errors.push('maxTurns must be at least 1');
  }
  if (thresholds.maxTokenBudget < 1) {
    errors.push('maxTokenBudget must be at least 1');
  }
  if (thresholds.preserveRecentTurns < 0) {
    errors.push('preserveRecentTurns must not be negative');
  }
  if (thresholds.preserveRecentTurns > thresholds.maxTurns) {
    errors.push('preserveRecentTurns must not exceed maxTurns');
  }

  return { valid: errors.length === 0, errors };
}

export function validateMemoryRetrievalLimits(limits: {
  maxResults: number;
  minRelevanceScore: number;
}): ValidationResult {
  const errors: string[] = [];

  if (limits.maxResults < 1) {
    errors.push('maxResults must be at least 1');
  }
  if (limits.minRelevanceScore < 0) {
    errors.push('minRelevanceScore must not be negative');
  }
  if (limits.minRelevanceScore > 1) {
    errors.push('minRelevanceScore must not exceed 1');
  }

  return { valid: errors.length === 0, errors };
}

export function validateBaseUrl(url: string): ValidationResult {
  if (!url) {
    return { valid: false, errors: ['Base URL must not be empty'] };
  }
  try {
    new URL(url);
    return { valid: true, errors: [] };
  } catch {
    return { valid: false, errors: [`Invalid URL: "${url}"`] };
  }
}

const VALID_SECRET_SYNC_POLICIES = new Set(['never', 'encrypted_only']);
const MIN_SYNC_INTERVAL_MS = 30_000;

export function validateSyncPreferences(prefs: SyncPreferences): ValidationResult {
  const errors: string[] = [];

  if (!VALID_SECRET_SYNC_POLICIES.has(prefs.secretSyncPolicy)) {
    errors.push(
      `Invalid secretSyncPolicy: "${prefs.secretSyncPolicy}". Must be one of: never, encrypted_only`,
    );
  }

  if (typeof prefs.syncIntervalMs !== 'number' || prefs.syncIntervalMs < MIN_SYNC_INTERVAL_MS) {
    errors.push(`syncIntervalMs must be at least ${MIN_SYNC_INTERVAL_MS}`);
  }

  return { valid: errors.length === 0, errors };
}

export function validateBridgePort(port: number): ValidationResult {
  const errors: string[] = [];

  if (!Number.isInteger(port)) {
    errors.push('bridgePort must be an integer');
  } else if (port < 1024 || port > 65535) {
    errors.push('bridgePort must be between 1024 and 65535');
  }

  return { valid: errors.length === 0, errors };
}

export function validateSettings(settings: Partial<AgentSettings>): ValidationResult {
  const errors: string[] = [];

  if (settings.defaultProvider !== undefined) {
    const r = validateProviderSelection(settings.defaultProvider);
    errors.push(...r.errors);
  }

  if (settings.compactionThresholds !== undefined) {
    const r = validateCompactionThresholds(settings.compactionThresholds);
    errors.push(...r.errors);
  }

  if (settings.memoryRetrievalLimits !== undefined) {
    const r = validateMemoryRetrievalLimits(settings.memoryRetrievalLimits);
    errors.push(...r.errors);
  }

  if (settings.syncPreferences !== undefined) {
    const r = validateSyncPreferences(settings.syncPreferences);
    errors.push(...r.errors);
  }

  if (settings.bridgePort !== undefined) {
    const r = validateBridgePort(settings.bridgePort);
    errors.push(...r.errors);
  }

  return { valid: errors.length === 0, errors };
}
