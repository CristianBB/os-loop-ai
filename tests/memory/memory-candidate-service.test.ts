import { describe, it, expect } from 'vitest';
import type { UUIDv7 } from '@/types';
import type { MemoryWriteDecision } from '@/types/runtime';
import {
  extractCandidate,
  extractCandidatesFromCheckpoint,
  shouldAcceptCandidate,
  type CandidateExtractionConfig,
  type AcceptancePolicy,
} from '@/lib/memory/memory-candidate-service';

const sessionId = '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7;
const messageId = '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7;
const checkpointId = '01942e8f-8e3a-7000-8000-000000000003' as UUIDv7;

const config: CandidateExtractionConfig = {
  minContentLength: 10,
  maxContentLength: 2000,
  allowedCategories: ['episodic', 'semantic', 'user', 'checkpoint'],
  defaultConfidence: 0.7,
  defaultImportance: 0.5,
};

const validDecision: MemoryWriteDecision = {
  type: 'memory_write',
  category: 'semantic',
  content: 'User prefers TypeScript over JavaScript',
  metadata: { confidence: 0.95, importance: 0.8 },
};

describe('extractCandidate', () => {
  it('returns a valid candidate from a well-formed decision', () => {
    const result = extractCandidate(validDecision, sessionId, messageId, config);
    expect(result).not.toBeNull();
    expect(result!.category).toBe('semantic');
    expect(result!.content).toBe('User prefers TypeScript over JavaScript');
    expect(result!.confidence).toBe(0.95);
    expect(result!.importance).toBe(0.8);
    expect(result!.sessionId).toBe(sessionId);
    expect(result!.messageId).toBe(messageId);
  });

  it('returns null when content is too short', () => {
    const decision: MemoryWriteDecision = { ...validDecision, content: 'short' };
    expect(extractCandidate(decision, sessionId, messageId, config)).toBeNull();
  });

  it('returns null when content is too long', () => {
    const decision: MemoryWriteDecision = { ...validDecision, content: 'x'.repeat(2001) };
    expect(extractCandidate(decision, sessionId, messageId, config)).toBeNull();
  });

  it('returns null when category is not in allowedCategories', () => {
    const restrictedConfig = { ...config, allowedCategories: ['episodic' as const] };
    expect(extractCandidate(validDecision, sessionId, messageId, restrictedConfig)).toBeNull();
  });

  it('uses default confidence when metadata lacks confidence', () => {
    const decision: MemoryWriteDecision = { ...validDecision, metadata: {} };
    const result = extractCandidate(decision, sessionId, messageId, config);
    expect(result!.confidence).toBe(0.7);
  });

  it('uses metadata confidence when present', () => {
    const result = extractCandidate(validDecision, sessionId, messageId, config);
    expect(result!.confidence).toBe(0.95);
  });

  it('uses default importance when metadata lacks importance', () => {
    const decision: MemoryWriteDecision = { ...validDecision, metadata: { confidence: 0.9 } };
    const result = extractCandidate(decision, sessionId, messageId, config);
    expect(result!.importance).toBe(0.5);
  });
});

describe('extractCandidatesFromCheckpoint', () => {
  it('converts valid checkpoint strings to candidates', () => {
    const candidates = ['User prefers concise responses', 'Project uses Vitest for testing'];
    const results = extractCandidatesFromCheckpoint(candidates, sessionId, checkpointId, config);
    expect(results).toHaveLength(2);
    expect(results[0].category).toBe('checkpoint');
    expect(results[0].content).toBe('User prefers concise responses');
    expect(results[0].sessionId).toBe(sessionId);
    expect(results[0].messageId).toBe(checkpointId);
  });

  it('skips invalid (too short) strings', () => {
    const candidates = ['ok', 'This is a valid checkpoint candidate'];
    const results = extractCandidatesFromCheckpoint(candidates, sessionId, checkpointId, config);
    expect(results).toHaveLength(1);
    expect(results[0].content).toBe('This is a valid checkpoint candidate');
  });
});

describe('shouldAcceptCandidate', () => {
  const policy: AcceptancePolicy = {
    minConfidence: 0.6,
    minImportance: 0.4,
    maxMemoriesPerSession: 100,
    blockedCategories: [],
  };

  const candidate = {
    sessionId,
    messageId,
    category: 'semantic' as const,
    content: 'User prefers TypeScript',
    confidence: 0.9,
    importance: 0.7,
  };

  it('accepts candidate meeting all policy thresholds', () => {
    expect(shouldAcceptCandidate(candidate, policy)).toBe(true);
  });

  it('rejects candidate below minConfidence', () => {
    expect(shouldAcceptCandidate({ ...candidate, confidence: 0.3 }, policy)).toBe(false);
  });

  it('rejects candidate below minImportance', () => {
    expect(shouldAcceptCandidate({ ...candidate, importance: 0.2 }, policy)).toBe(false);
  });

  it('rejects candidate with blocked category', () => {
    const strictPolicy = { ...policy, blockedCategories: ['semantic' as const] };
    expect(shouldAcceptCandidate(candidate, strictPolicy)).toBe(false);
  });
});
