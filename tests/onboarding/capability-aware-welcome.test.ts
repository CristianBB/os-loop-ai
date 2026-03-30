import { describe, it, expect } from 'vitest';
import {
  buildCapabilitySummary,
  buildWelcomeMessage,
} from '@/lib/onboarding/capability-aware-welcome';
import type { RuntimeCapabilitySnapshot } from '@/lib/runtime/runtime-capability-snapshot';

function makeAllActiveSnapshot(
  overrides: Partial<RuntimeCapabilitySnapshot> = {},
): RuntimeCapabilitySnapshot {
  return {
    llmProvider: { name: 'LLM Provider', state: 'active', detail: 'OpenAI gpt-4 (128,000 context, streaming, function calling)' },
    voice: { name: 'Voice', state: 'active', detail: 'Voice input, output available via openai' },
    memory: { name: 'Memory', state: 'active', detail: '10 entries stored, retrieval enabled' },
    vault: { name: 'Vault', state: 'active', detail: 'Encrypted storage with stored secrets' },
    scheduler: { name: 'Scheduler', state: 'active', detail: 'Background task scheduling available' },
    marketplace: { name: 'Marketplace', state: 'active', detail: 'Skill discovery and installation available' },
    sync: { name: 'Sync', state: 'active', detail: 'Cross-device sync enabled' },
    tools: [{ name: 'local_datetime', description: 'Returns current date/time' }],
    skills: [{ name: 'summarize', description: 'Summarize text', capabilities: ['text'] }],
    onboardingStage: 'onboarding_complete',
    locale: 'en',
    pendingApprovalCount: 0,
    ...overrides,
  };
}

function makePartialSnapshot(): RuntimeCapabilitySnapshot {
  return makeAllActiveSnapshot({
    voice: { name: 'Voice', state: 'not_configured', detail: 'Voice features available with providers that support them (e.g., OpenAI).' },
    sync: { name: 'Sync', state: 'not_configured', detail: 'Cross-device sync available but disabled. Enable in Settings.' },
  });
}

describe('buildCapabilitySummary', () => {
  it('maps all-active snapshot to 7 active entries and 0 notConfigured', () => {
    const summary = buildCapabilitySummary(makeAllActiveSnapshot());
    expect(summary.active).toHaveLength(7);
    expect(summary.notConfigured).toHaveLength(0);
  });

  it('moves not_configured entries to notConfigured array with setup hints', () => {
    const summary = buildCapabilitySummary(makePartialSnapshot());
    expect(summary.notConfigured).toHaveLength(2);
    const voiceEntry = summary.notConfigured.find((e) => e.name === 'Voice');
    expect(voiceEntry).toBeDefined();
    expect(voiceEntry!.setupHint.length).toBeGreaterThan(0);
    const syncEntry = summary.notConfigured.find((e) => e.name === 'Sync');
    expect(syncEntry).toBeDefined();
  });

  it('excludes unavailable entries from both arrays', () => {
    const snapshot = makeAllActiveSnapshot({
      voice: { name: 'Voice', state: 'unavailable', detail: 'Not available' },
    });
    const summary = buildCapabilitySummary(snapshot);
    expect(summary.active.find((e) => e.name === 'Voice')).toBeUndefined();
    expect(summary.notConfigured.find((e) => e.name === 'Voice')).toBeUndefined();
  });

  it('counts skills and tools from the snapshot', () => {
    const summary = buildCapabilitySummary(makeAllActiveSnapshot());
    expect(summary.skillCount).toBe(1);
    expect(summary.toolCount).toBe(1);
  });

  it('returns zero counts when no tools or skills', () => {
    const summary = buildCapabilitySummary(
      makeAllActiveSnapshot({ tools: [], skills: [] }),
    );
    expect(summary.skillCount).toBe(0);
    expect(summary.toolCount).toBe(0);
  });
});

describe('buildWelcomeMessage', () => {
  it('opens with a greeting and the agent name', () => {
    const text = buildWelcomeMessage('en');
    expect(text).toMatch(/^Hi/i);
    expect(text).toContain('Loop');
  });

  it('describes the agent role in human terms', () => {
    const text = buildWelcomeMessage('en');
    expect(text).toMatch(/help|adapt|organize|automate/i);
  });

  it('asks personalization questions', () => {
    const text = buildWelcomeMessage('en');
    expect(text).toMatch(/name/i);
    expect(text).toMatch(/use me for|use .* for/i);
    expect(text).toMatch(/direct|brief|detailed|explanatory/i);
  });

  it('does not contain technical capability terms', () => {
    const text = buildWelcomeMessage('en');
    const forbidden = [
      'LLM Provider', 'Vault', 'Scheduler', 'Marketplace',
      'Sync', 'Voice', 'context window', 'streaming',
      'API key', 'function calling', 'AES-GCM', 'Web Crypto',
      'encrypted', 'vector', 'IndexedDB',
    ];
    for (const term of forbidden) {
      expect(text.toLowerCase()).not.toContain(term.toLowerCase());
    }
  });

  it('is under 800 characters', () => {
    const text = buildWelcomeMessage('en');
    expect(text.length).toBeLessThan(800);
  });

  it('produces non-empty text for all 8 supported languages', () => {
    const languages = ['en', 'es', 'fr', 'de', 'pt', 'ja', 'zh', 'ko'];
    for (const lang of languages) {
      const text = buildWelcomeMessage(lang);
      expect(text.length).toBeGreaterThan(50);
    }
  });

  it('produces distinct text for English and Spanish', () => {
    const en = buildWelcomeMessage('en');
    const es = buildWelcomeMessage('es');
    expect(en).not.toBe(es);
  });

  it('falls back to English for unknown languages', () => {
    const text = buildWelcomeMessage('xx');
    const en = buildWelcomeMessage('en');
    expect(text).toBe(en);
  });

  it('includes Spanish diacritics for Spanish locale', () => {
    const text = buildWelcomeMessage('es');
    expect(text).toMatch(/[áéíóúñ¿¡]/i);
  });
});
