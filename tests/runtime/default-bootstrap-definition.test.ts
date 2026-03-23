import { describe, it, expect } from 'vitest';
import { createDefaultBootstrapDocuments } from '@/lib/agent/defaults/default-bootstrap-definition';
import type { UUIDv7, IsoDateString, AgentSettings } from '@/types';

function idGen(): UUIDv7 {
  return crypto.randomUUID() as UUIDv7;
}

function tsGen(): IsoDateString {
  return new Date().toISOString() as IsoDateString;
}

describe('createDefaultBootstrapDocuments', () => {
  it('default settings model matches the default provider defaultModelPerProvider entry', () => {
    const docs = createDefaultBootstrapDocuments(idGen, tsGen);
    const settings = docs.find((d) => d.documentType === 'agent_settings') as AgentSettings;

    expect(settings).toBeDefined();
    const providerDefault =
      settings.defaultModelPerProvider[settings.defaultProvider as keyof typeof settings.defaultModelPerProvider];
    expect(settings.model).toBe(providerDefault);
  });
});
