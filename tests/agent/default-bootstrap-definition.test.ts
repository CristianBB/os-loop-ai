import { describe, it, expect, beforeEach } from 'vitest';
import { createDefaultBootstrapDocuments } from '@/lib/agent/defaults/default-bootstrap-definition';
import type {
  AgentDocumentType,
  AgentProfile,
  AgentSettings,
  BootstrapDefinition,
  IsoDateString,
  UUIDv7,
} from '@/types';

const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;
let idCounter = 0;
const idGen = (): UUIDv7 =>
  `01942e8f-8e3a-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
const tsGen = (): IsoDateString => ts;

describe('createDefaultBootstrapDocuments', () => {
  beforeEach(() => {
    idCounter = 0;
  });

  it('returns exactly 8 documents', () => {
    const docs = createDefaultBootstrapDocuments(idGen, tsGen);
    expect(docs).toHaveLength(8);
  });

  it('contains each AgentDocumentType exactly once', () => {
    const docs = createDefaultBootstrapDocuments(idGen, tsGen);
    const types = docs.map((d) => d.documentType);
    const expectedTypes: AgentDocumentType[] = [
      'agent_profile',
      'identity_definition',
      'soul_definition',
      'user_model',
      'policy_set',
      'agent_settings',
      'boot_definition',
      'bootstrap_definition',
    ];
    for (const t of expectedTypes) {
      expect(types.filter((dt) => dt === t)).toHaveLength(1);
    }
  });

  it('all documents have version 1', () => {
    const docs = createDefaultBootstrapDocuments(idGen, tsGen);
    for (const doc of docs) {
      expect(doc.version).toBe(1);
    }
  });

  it('all documents have valid id, createdAt, updatedAt', () => {
    const docs = createDefaultBootstrapDocuments(idGen, tsGen);
    for (const doc of docs) {
      expect(doc.id).toBeTruthy();
      expect(doc.createdAt).toBe(ts);
      expect(doc.updatedAt).toBe(ts);
    }
  });

  it('all documents have unique IDs', () => {
    const docs = createDefaultBootstrapDocuments(idGen, tsGen);
    const ids = new Set(docs.map((d) => d.id));
    expect(ids.size).toBe(8);
  });

  it('BootstrapDefinition has completed: false', () => {
    const docs = createDefaultBootstrapDocuments(idGen, tsGen);
    const bootstrap = docs.find((d) => d.documentType === 'bootstrap_definition') as BootstrapDefinition;
    expect(bootstrap.completed).toBe(false);
    expect(bootstrap.completedAt).toBeNull();
  });

  it('AgentProfile has name "Loop"', () => {
    const docs = createDefaultBootstrapDocuments(idGen, tsGen);
    const profile = docs.find((d) => d.documentType === 'agent_profile') as AgentProfile;
    expect(profile.name).toBe('Loop');
    expect(profile.bio).toBeTruthy();
  });

  it('AgentSettings has correct defaults', () => {
    const docs = createDefaultBootstrapDocuments(idGen, tsGen);
    const settings = docs.find((d) => d.documentType === 'agent_settings') as AgentSettings;
    expect(settings.defaultProvider).toBe('openai');
    expect(settings.model).toBe('gpt-5.4');
    expect(settings.temperature).toBe(0.7);
    expect(settings.maxTokens).toBe(4096);
    expect(settings.compactionThresholds.maxTurns).toBe(50);
  });
});
