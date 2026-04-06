import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  generateSkill,
  generateSkillWithContext,
  parseModuleFromLlm,
  parseDelimitedResponse,
  validateGeneratedModule,
  validateParsedOutput,
  buildGenerationSystemPrompt,
  buildManifestFromParsed,
} from '@/lib/skills/skill-generation-service';
import type { SkillGenerationDeps, ParsedSkillOutput, SkillGenerationResult } from '@/lib/skills/skill-generation-service';
import { createSkillRegistry } from '@/lib/skills/skill-registry';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import type { SkillPackage, UUIDv7, IsoDateString, LlmProvider, LlmResponse } from '@/types';
import type { SkillPackageRepository } from '@/lib/db/repositories/interfaces';
import { makeSkillId, resetSkillIdCounter } from './skill-test-helpers';

function createInMemoryRepo<T extends { id: string }>() {
  const store = new Map<string, T>();
  return {
    async get(id: string) { return store.get(id); },
    async getAll() { return [...store.values()]; },
    async put(entity: T) { store.set(entity.id, entity); return entity.id; },
    async bulkPut(entities: T[]) { entities.forEach((e) => store.set(e.id, e)); return entities.map((e) => e.id); },
    async delete(id: string) { store.delete(id); },
    async count() { return store.size; },
    async clear() { store.clear(); },
  };
}

function createPackageRepo(): SkillPackageRepository {
  const base = createInMemoryRepo<SkillPackage>();
  return {
    ...base,
    async getByLifecycleState() { return []; },
    async getBySourceType() { return []; },
    async getByAuthorshipOrigin() { return []; },
  };
}

// --- JSON fixture (backward compat — used by text-based parsing tests) ---

const VALID_SKILL_JSON = JSON.stringify({
  name: 'gmail-reader',
  description: 'Reads emails from Gmail inbox',
  capabilities: ['email-read'],
  inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
  outputSchema: { type: 'object', properties: { emails: { type: 'array' } }, required: ['emails'] },
  moduleSource: 'export async function execute(args, host) { const result = await host.llm.complete({ purposeId: "search", systemPrompt: "Search Gmail", messages: [{ role: "user", content: args.query }] }); return { emails: [result] }; }',
});

// --- Raw structured output fixture (inputSchema/outputSchema array format) ---

const VALID_SKILL_RAW_JSON = JSON.stringify({
  name: 'gmail-reader',
  description: 'Reads emails from Gmail inbox',
  capabilities: ['email-read'],
  inputSchema: [{ name: 'query', type: 'string', description: 'Search query', required: true }],
  outputSchema: [{ name: 'emails', type: 'array', description: 'Email results', required: true }],
  moduleSource: 'export async function execute(args, host) { const result = await host.llm.complete({ purposeId: "search", systemPrompt: "Search Gmail", messages: [{ role: "user", content: args.query }] }); return { emails: [result] }; }',
});

// --- Delimited format fixtures ---

const VALID_DELIMITED_SIMPLE = `---SKILL_META---
{
  "name": "word-counter",
  "description": "Counts words in text",
  "capabilities": ["text-analysis"],
  "inputSchema": { "type": "object", "properties": { "text": { "type": "string" } }, "required": ["text"] },
  "outputSchema": { "type": "object", "properties": { "count": { "type": "number" } }, "required": ["count"] },
  "manifest": {
    "oauth": [],
    "llmUsage": [],
    "wasm": [],
    "permissions": [{ "kind": "storage", "scope": "cache", "description": "Cache word counts" }],
    "sandbox": { "isolation": "standard", "maxExecutionMs": 5000, "maxMemoryMB": 16, "allowedGlobals": [], "networkRules": [] }
  }
}
---SKILL_MODULE---
export async function execute(args, host) {
  const words = args.text.split(/\\s+/).filter(Boolean);
  return { count: words.length };
}
---END_SKILL---`;

const VALID_DELIMITED_OAUTH = `---SKILL_META---
{
  "name": "gmail-reader",
  "description": "Reads and classifies emails from Gmail",
  "capabilities": ["email-read", "email-classify"],
  "inputSchema": { "type": "object", "properties": { "query": { "type": "string" } }, "required": ["query"] },
  "outputSchema": { "type": "object", "properties": { "emails": { "type": "array" } }, "required": ["emails"] },
  "manifest": {
    "oauth": [{
      "providerId": "google",
      "displayName": "Google Gmail",
      "grantType": "authorization_code",
      "authorizationUrl": "https://accounts.google.com/o/oauth2/v2/auth",
      "tokenUrl": "https://oauth2.googleapis.com/token",
      "scopes": ["https://www.googleapis.com/auth/gmail.readonly"],
      "pkceRequired": true,
      "clientIdBinding": "GOOGLE_CLIENT_ID",
      "redirectPath": "/oauth/callback"
    }],
    "llmUsage": [{
      "purposeId": "classify-email",
      "kind": "classification",
      "description": "Classify email importance",
      "estimatedTokenBudget": 500,
      "modelPreference": null,
      "temperatureHint": 0.0
    }],
    "wasm": [],
    "permissions": [
      { "kind": "network", "scope": "gmail-api", "description": "Access Gmail API" },
      { "kind": "llm", "scope": "classify", "description": "Classify emails" },
      { "kind": "vault", "scope": "google-creds", "description": "Read Google credentials" }
    ],
    "sandbox": {
      "isolation": "standard",
      "maxExecutionMs": 30000,
      "maxMemoryMB": 64,
      "allowedGlobals": [],
      "networkRules": [
        { "urlPattern": "https://gmail.googleapis.com/*", "methods": ["GET"], "description": "Gmail API read" }
      ]
    }
  }
}
---SKILL_MODULE---
export async function execute(args, host) {
  const token = await host.oauth.getToken("google");
  const url = \`https://gmail.googleapis.com/gmail/v1/users/me/messages?q=\${encodeURIComponent(args.query)}\`;
  const response = await host.network.fetch(url, {
    headers: { Authorization: \`Bearer \${token}\` },
  });
  const data = await response.json();

  const classified = [];
  for (const msg of data.messages ?? []) {
    const classification = await host.llm.complete({
      purposeId: "classify-email",
      systemPrompt: "Classify this email as important, normal, or low-priority.",
      messages: [{ role: "user", content: msg.id }],
      temperature: 0.0,
    });
    classified.push({ id: msg.id, priority: classification });
  }
  return { emails: classified };
}
---END_SKILL---`;

const VALID_DELIMITED_PERMISSIONS = `---SKILL_META---
{
  "name": "secure-notes",
  "description": "Stores encrypted notes using vault",
  "capabilities": ["note-storage"],
  "inputSchema": { "type": "object", "properties": { "note": { "type": "string" } }, "required": ["note"] },
  "outputSchema": { "type": "object", "properties": { "stored": { "type": "boolean" } }, "required": ["stored"] },
  "manifest": {
    "oauth": [],
    "llmUsage": [],
    "wasm": [],
    "permissions": [
      { "kind": "storage", "scope": "notes", "description": "Store notes locally" },
      { "kind": "vault", "scope": "encryption-key", "description": "Access encryption key" }
    ],
    "sandbox": { "isolation": "standard", "maxExecutionMs": 5000, "maxMemoryMB": 16, "allowedGlobals": [], "networkRules": [] }
  }
}
---SKILL_MODULE---
export async function execute(args, host) {
  const key = await host.vault.resolveBinding("encryption-key");
  await host.storage.set("note-" + Date.now(), args.note);
  host.log.info("Note stored successfully");
  return { stored: true };
}
---END_SKILL---`;

const DELIMITED_WITH_TEMPLATE_LITERALS = `---SKILL_META---
{
  "name": "template-skill",
  "description": "Skill with complex code",
  "capabilities": ["test"],
  "inputSchema": { "type": "object", "properties": {}, "required": [] },
  "outputSchema": { "type": "object", "properties": { "result": { "type": "string" } }, "required": ["result"] },
  "manifest": {
    "oauth": [],
    "llmUsage": [],
    "wasm": [],
    "permissions": [],
    "sandbox": { "isolation": "standard", "maxExecutionMs": 5000, "maxMemoryMB": 16, "allowedGlobals": [], "networkRules": [] }
  }
}
---SKILL_MODULE---
export async function execute(args, host) {
  const name = "world";
  const greeting = \`Hello \${name}!\`;
  const regex = /\\d+\\.\\d+/g;
  const quote = "She said \\"hello\\"";
  const multiline = \`Line 1
Line 2
Line 3\`;
  return { result: greeting };
}
---END_SKILL---`;

// --- OAuth enrichment fixtures ---

const DELIMITED_OAUTH_INCOMPLETE_KNOWN = `---SKILL_META---
{
  "name": "github-issues",
  "description": "Lists GitHub issues",
  "capabilities": ["github-issues"],
  "inputSchema": { "type": "object", "properties": { "repo": { "type": "string" } }, "required": ["repo"] },
  "outputSchema": { "type": "object", "properties": { "issues": { "type": "array" } }, "required": ["issues"] },
  "manifest": {
    "oauth": [{
      "providerId": "github",
      "scopes": ["repo"]
    }],
    "llmUsage": [],
    "wasm": [],
    "permissions": [
      { "kind": "network", "scope": "github-api", "description": "Access GitHub API" },
      { "kind": "vault", "scope": "github-creds", "description": "Read GitHub credentials" }
    ],
    "sandbox": {
      "isolation": "standard",
      "maxExecutionMs": 30000,
      "maxMemoryMB": 64,
      "allowedGlobals": [],
      "networkRules": [
        { "urlPattern": "https://api.github.com/*", "methods": ["GET"], "description": "GitHub API read" }
      ]
    }
  }
}
---SKILL_MODULE---
export async function execute(args, host) {
  const token = await host.oauth.getToken("github");
  const url = \`https://api.github.com/repos/\${args.repo}/issues\`;
  const response = await host.network.fetch(url, {
    headers: { Authorization: \`Bearer \${token}\`, Accept: "application/vnd.github.v3+json" },
  });
  const data = await response.json();
  return { issues: data };
}
---END_SKILL---`;

const DELIMITED_OAUTH_UNKNOWN_PROVIDER = `---SKILL_META---
{
  "name": "acme-reader",
  "description": "Reads data from Acme API",
  "capabilities": ["acme-read"],
  "inputSchema": { "type": "object", "properties": { "query": { "type": "string" } }, "required": ["query"] },
  "outputSchema": { "type": "object", "properties": { "data": { "type": "array" } }, "required": ["data"] },
  "manifest": {
    "oauth": [{
      "providerId": "acme-corp"
    }],
    "llmUsage": [],
    "wasm": [],
    "permissions": [
      { "kind": "network", "scope": "acme-api", "description": "Access Acme API" }
    ],
    "sandbox": {
      "isolation": "standard",
      "maxExecutionMs": 30000,
      "maxMemoryMB": 64,
      "allowedGlobals": [],
      "networkRules": [
        { "urlPattern": "https://api.acme.com/*", "methods": ["GET"], "description": "Acme API read" }
      ]
    }
  }
}
---SKILL_MODULE---
export async function execute(args, host) {
  const token = await host.oauth.getToken("acme-corp");
  const response = await host.network.fetch("https://api.acme.com/data?q=" + encodeURIComponent(args.query), {
    headers: { Authorization: "Bearer " + token },
  });
  const data = await response.json();
  return { data };
}
---END_SKILL---`;

// --- Mock LLM provider ---

function createMockLlmProvider(
  textContentOrArray: string | null | (string | null)[] = [VALID_SKILL_RAW_JSON],
): LlmProvider {
  const responses = Array.isArray(textContentOrArray)
    ? textContentOrArray
    : [textContentOrArray];
  let callIndex = 0;

  return {
    id: 'test-provider',
    name: 'Test Provider',
    capabilities: {
      streaming: false,
      functionCalling: true,
      structuredOutput: true,
      vision: false,
      maxContextTokens: 8000,
    },
    generateResponse: vi.fn(async (): Promise<LlmResponse> => ({
      textContent: responses[Math.min(callIndex++, responses.length - 1)] ?? null,
      toolCalls: [],
      stopReason: 'end_turn',
    })),
    generateStructuredResponse: vi.fn(async (): Promise<Record<string, unknown>> => {
      const text = responses[Math.min(callIndex++, responses.length - 1)];
      if (!text) throw new Error('LLM returned empty response');
      return JSON.parse(text) as Record<string, unknown>;
    }),
    async *generateResponseStream() {
      yield { type: 'done' as const, stopReason: 'end_turn' as const };
    },
  };
}

function assertSuccess(result: SkillGenerationResult): asserts result is { status: 'success'; skillId: UUIDv7; skillName: string } {
  expect(result.status).toBe('success');
}

describe('SkillGenerationService', () => {
  let deps: SkillGenerationDeps;
  let packageRepo: SkillPackageRepository;
  let mockLlm: LlmProvider;

  beforeEach(() => {
    resetSkillIdCounter();
    packageRepo = createPackageRepo();
    mockLlm = createMockLlmProvider();
    deps = {
      llmProvider: mockLlm,
      packageRepo,
      skillRegistry: createSkillRegistry(),
      toolRegistry: createToolRegistry(),
      idGen: () => makeSkillId(),
      tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString,
    };
  });

  // --- parseDelimitedResponse ---

  describe('parseDelimitedResponse', () => {
    it('parses valid delimited format', () => {
      const result = parseDelimitedResponse(VALID_DELIMITED_SIMPLE);
      expect(result).not.toBeNull();
      expect(result!.name).toBe('word-counter');
      expect(result!.description).toBe('Counts words in text');
      expect(result!.capabilities).toEqual(['text-analysis']);
      expect(result!.moduleSource).toContain('execute');
      expect(result!.moduleSource).toContain('split');
    });

    it('returns null when delimiters are missing', () => {
      expect(parseDelimitedResponse('Just some plain text')).toBeNull();
      expect(parseDelimitedResponse(VALID_SKILL_JSON)).toBeNull();
    });

    it('throws when meta JSON is malformed', () => {
      const bad = `---SKILL_META---
{ invalid json here
---SKILL_MODULE---
export async function execute(args, host) { return {}; }
---END_SKILL---`;
      expect(() => parseDelimitedResponse(bad)).toThrow();
    });

    it('preserves module code with JSON-hostile characters', () => {
      const result = parseDelimitedResponse(DELIMITED_WITH_TEMPLATE_LITERALS);
      expect(result).not.toBeNull();
      expect(result!.moduleSource).toContain('`Hello ${name}!`');
      expect(result!.moduleSource).toContain('/\\d+\\.\\d+/g');
      expect(result!.moduleSource).toContain('"She said \\"hello\\""');
      expect(result!.moduleSource).toContain('Line 1\nLine 2\nLine 3');
    });

    it('handles extra whitespace around delimiters', () => {
      const padded = `

---SKILL_META---

${JSON.stringify({
  name: 'padded',
  description: 'Padded skill',
  capabilities: ['test'],
  inputSchema: { type: 'object', properties: {}, required: [] },
  outputSchema: { type: 'object', properties: {}, required: [] },
  manifest: {},
})}

---SKILL_MODULE---

export async function execute(args, host) { return {}; }

---END_SKILL---

`;
      const result = parseDelimitedResponse(padded);
      expect(result).not.toBeNull();
      expect(result!.name).toBe('padded');
      expect(result!.moduleSource).toContain('execute');
    });

    it('parses meta JSON wrapped in markdown fences', () => {
      const text = `---SKILL_META---
\`\`\`json
${JSON.stringify({
  name: 'fenced',
  description: 'Fenced meta',
  capabilities: ['test'],
  inputSchema: { type: 'object', properties: {}, required: [] },
  outputSchema: { type: 'object', properties: {}, required: [] },
  manifest: {},
})}
\`\`\`
---SKILL_MODULE---
export async function execute(args, host) { return {}; }
---END_SKILL---`;
      const result = parseDelimitedResponse(text);
      expect(result).not.toBeNull();
      expect(result!.name).toBe('fenced');
    });

    it('parses meta JSON when LLM adds prose before the JSON object', () => {
      const text = `---SKILL_META---
Here is the metadata for the skill:
${JSON.stringify({
  name: 'with-prose',
  description: 'Prose before JSON',
  capabilities: ['test'],
  inputSchema: { type: 'object', properties: {}, required: [] },
  outputSchema: { type: 'object', properties: {}, required: [] },
  manifest: {},
})}
---SKILL_MODULE---
export async function execute(args, host) { return {}; }
---END_SKILL---`;
      const result = parseDelimitedResponse(text);
      expect(result).not.toBeNull();
      expect(result!.name).toBe('with-prose');
    });

    it('extracts OAuth manifest fields correctly', () => {
      const result = parseDelimitedResponse(VALID_DELIMITED_OAUTH);
      expect(result).not.toBeNull();
      expect(result!.manifest.oauth).toHaveLength(1);
      expect(result!.manifest.oauth![0].providerId).toBe('google');
      expect(result!.manifest.oauth![0].pkceRequired).toBe(true);
      expect(result!.manifest.oauth![0].scopes).toContain('https://www.googleapis.com/auth/gmail.readonly');
      expect(result!.manifest.llmUsage).toHaveLength(1);
      expect(result!.manifest.llmUsage![0].purposeId).toBe('classify-email');
      expect(result!.manifest.llmUsage![0].kind).toBe('classification');
      expect(result!.manifest.permissions).toHaveLength(3);
      expect(result!.manifest.sandbox!.networkRules).toHaveLength(1);
    });
  });

  // --- parseModuleFromLlm ---

  describe('parseModuleFromLlm', () => {
    it('parses delimited format first', () => {
      const result = parseModuleFromLlm(VALID_DELIMITED_SIMPLE);
      expect(result.name).toBe('word-counter');
      expect(result.moduleSource).toContain('split');
    });

    it('parses direct JSON as fallback', () => {
      const result = parseModuleFromLlm(VALID_SKILL_JSON);
      expect(result.name).toBe('gmail-reader');
      expect(result.moduleSource).toContain('execute');
    });

    it('extracts JSON from markdown fences', () => {
      const wrapped = `Here is the skill:\n\`\`\`json\n${VALID_SKILL_JSON}\n\`\`\`\nDone!`;
      const result = parseModuleFromLlm(wrapped);
      expect(result.name).toBe('gmail-reader');
    });

    it('extracts JSON by brace-matching', () => {
      const wrapped = `Sure! ${VALID_SKILL_JSON} Hope this helps.`;
      const result = parseModuleFromLlm(wrapped);
      expect(result.name).toBe('gmail-reader');
    });

    it('throws on completely invalid output', () => {
      expect(() => parseModuleFromLlm("I can't generate skills.")).toThrow(
        /Failed to parse LLM output/,
      );
    });

    it('prefers delimited format over JSON when both present', () => {
      const mixed = `${VALID_DELIMITED_SIMPLE}\n\nAlso here is JSON: ${VALID_SKILL_JSON}`;
      const result = parseModuleFromLlm(mixed);
      expect(result.name).toBe('word-counter');
    });

    it('parses delimited format when meta JSON is wrapped in markdown fences', () => {
      const text = `---SKILL_META---
\`\`\`json
${JSON.stringify({
  name: 'fenced-meta',
  description: 'Skill with fenced meta',
  capabilities: ['test'],
  inputSchema: { type: 'object', properties: {}, required: [] },
  outputSchema: { type: 'object', properties: {}, required: [] },
  manifest: {},
})}
\`\`\`
---SKILL_MODULE---
export async function execute(args, host) { return {}; }
---END_SKILL---`;
      const result = parseModuleFromLlm(text);
      expect(result.name).toBe('fenced-meta');
    });

    it('parses delimited format when meta JSON has leading prose', () => {
      const text = `---SKILL_META---
Here is the metadata:
${JSON.stringify({
  name: 'prose-meta',
  description: 'Skill with prose before JSON',
  capabilities: ['test'],
  inputSchema: { type: 'object', properties: {}, required: [] },
  outputSchema: { type: 'object', properties: {}, required: [] },
  manifest: {},
})}
---SKILL_MODULE---
export async function execute(args, host) { return {}; }
---END_SKILL---`;
      const result = parseModuleFromLlm(text);
      expect(result.name).toBe('prose-meta');
    });

    it('parses delimited format with trailing commas in meta JSON', () => {
      const text = `---SKILL_META---
{
  "name": "trailing-comma",
  "description": "Skill with trailing commas",
  "capabilities": ["test",],
  "inputSchema": { "type": "object", "properties": {}, "required": [], },
  "outputSchema": { "type": "object", "properties": {}, "required": [] },
  "manifest": {},
}
---SKILL_MODULE---
export async function execute(args, host) { return {}; }
---END_SKILL---`;
      const result = parseModuleFromLlm(text);
      expect(result.name).toBe('trailing-comma');
    });
  });

  // --- validateParsedOutput ---

  describe('validateParsedOutput', () => {
    it('returns empty array for valid output', () => {
      const parsed = parseDelimitedResponse(VALID_DELIMITED_SIMPLE)!;
      expect(validateParsedOutput(parsed)).toEqual([]);
    });

    it('reports missing name', () => {
      const parsed = parseDelimitedResponse(VALID_DELIMITED_SIMPLE)!;
      parsed.name = '';
      const errors = validateParsedOutput(parsed);
      expect(errors).toContain('Missing or invalid "name" field (must be a non-empty string)');
    });

    it('reports missing description', () => {
      const parsed = parseDelimitedResponse(VALID_DELIMITED_SIMPLE)!;
      parsed.description = '';
      const errors = validateParsedOutput(parsed);
      expect(errors).toContain('Missing or invalid "description" field');
    });

    it('reports empty capabilities', () => {
      const parsed = parseDelimitedResponse(VALID_DELIMITED_SIMPLE)!;
      parsed.capabilities = [];
      const errors = validateParsedOutput(parsed);
      expect(errors).toContain('Must have at least one capability');
    });

    it('reports empty moduleSource', () => {
      const parsed = parseDelimitedResponse(VALID_DELIMITED_SIMPLE)!;
      parsed.moduleSource = '';
      const errors = validateParsedOutput(parsed);
      expect(errors).toContain('moduleSource is empty');
    });

    it('reports moduleSource without execute function', () => {
      const parsed = parseDelimitedResponse(VALID_DELIMITED_SIMPLE)!;
      parsed.moduleSource = 'export function run() { return 1; }';
      const errors = validateParsedOutput(parsed);
      expect(errors).toContain('moduleSource must export an "execute" function');
    });

    it('reports OAuth entry missing providerId', () => {
      const parsed = parseDelimitedResponse(VALID_DELIMITED_OAUTH)!;
      (parsed.manifest.oauth![0] as unknown as Record<string, unknown>).providerId = '';
      const errors = validateParsedOutput(parsed);
      expect(errors).toContain('OAuth entry missing providerId');
    });

    it('reports OAuth entry missing tokenUrl', () => {
      const parsed = parseDelimitedResponse(VALID_DELIMITED_OAUTH)!;
      (parsed.manifest.oauth![0] as unknown as Record<string, unknown>).tokenUrl = '';
      const errors = validateParsedOutput(parsed);
      expect(errors).toContain('OAuth entry missing tokenUrl');
    });

    it('reports OAuth entry with empty scopes array', () => {
      const parsed = parseDelimitedResponse(VALID_DELIMITED_OAUTH)!;
      (parsed.manifest.oauth![0] as unknown as Record<string, unknown>).scopes = [];
      const errors = validateParsedOutput(parsed);
      expect(errors).toContain('OAuth entry has empty scopes array');
    });

    it('reports llmUsage entry missing purposeId', () => {
      const parsed = parseDelimitedResponse(VALID_DELIMITED_OAUTH)!;
      (parsed.manifest.llmUsage![0] as unknown as Record<string, unknown>).purposeId = '';
      const errors = validateParsedOutput(parsed);
      expect(errors).toContain('llmUsage entry missing purposeId');
    });

    it('reports llmUsage entry missing kind', () => {
      const parsed = parseDelimitedResponse(VALID_DELIMITED_OAUTH)!;
      (parsed.manifest.llmUsage![0] as unknown as Record<string, unknown>).kind = '';
      const errors = validateParsedOutput(parsed);
      expect(errors).toContain('llmUsage entry missing kind');
    });

    it('reports permission entry missing kind', () => {
      const parsed = parseDelimitedResponse(VALID_DELIMITED_PERMISSIONS)!;
      (parsed.manifest.permissions![0] as unknown as Record<string, unknown>).kind = '';
      const errors = validateParsedOutput(parsed);
      expect(errors).toContain('Permission entry missing kind');
    });

    it('reports permission entry missing scope', () => {
      const parsed = parseDelimitedResponse(VALID_DELIMITED_PERMISSIONS)!;
      (parsed.manifest.permissions![0] as unknown as Record<string, unknown>).scope = '';
      const errors = validateParsedOutput(parsed);
      expect(errors).toContain('Permission entry missing scope');
    });

    it('reports network rule missing urlPattern', () => {
      const parsed = parseDelimitedResponse(VALID_DELIMITED_OAUTH)!;
      (parsed.manifest.sandbox!.networkRules[0] as unknown as Record<string, unknown>).urlPattern = '';
      const errors = validateParsedOutput(parsed);
      expect(errors).toContain('Network rule missing urlPattern');
    });

    it('reports network rule missing methods', () => {
      const parsed = parseDelimitedResponse(VALID_DELIMITED_OAUTH)!;
      (parsed.manifest.sandbox!.networkRules[0] as unknown as Record<string, unknown>).methods = [];
      const errors = validateParsedOutput(parsed);
      expect(errors).toContain('Network rule missing methods');
    });

    it('returns empty array for skill with no OAuth', () => {
      const parsed = parseDelimitedResponse(VALID_DELIMITED_SIMPLE)!;
      expect(parsed.manifest.oauth).toEqual([]);
      expect(validateParsedOutput(parsed)).toEqual([]);
    });
  });

  // --- validateGeneratedModule ---

  describe('validateGeneratedModule', () => {
    it('accepts valid module source', () => {
      expect(() => validateGeneratedModule(
        'export async function execute(args, host) { return { result: "ok" }; }',
      )).not.toThrow();
    });

    it('rejects empty module source', () => {
      expect(() => validateGeneratedModule('')).toThrow(/non-empty moduleSource/);
    });

    it('rejects module without execute function', () => {
      expect(() => validateGeneratedModule('export function run() { return 1; }')).toThrow(
        /execute/,
      );
    });
  });

  // --- generateSkill ---

  describe('generateSkill', () => {
    it('creates and activates a skill from valid JSON LLM output', async () => {
      const result = await generateSkill(deps, 'Read Gmail emails', ['Must use Gmail API v1']);

      assertSuccess(result);
      expect(result.skillId).toBeTruthy();
      expect(result.skillName).toBe('gmail-reader');

      const drafts = await packageRepo.getAll();
      expect(drafts.length).toBe(1);
      expect(drafts[0].sourceType).toBe('generated');
      expect(drafts[0].authorship.origin).toBe('agent');

      const packages = await packageRepo.getAll();
      expect(packages.length).toBe(1);
      expect(packages[0].lifecycleState).toBe('ready');
      expect(packages[0].name).toBe('gmail-reader');

      // activateSkill no longer registers in the skill registry
      const pkg = await packageRepo.get(result.skillId);
      expect(pkg).toBeTruthy();
      expect(pkg!.name).toBe('gmail-reader');
    });

    it('creates and activates a skill from structured output', async () => {
      const wordCounterJson = JSON.stringify({
        name: 'word-counter',
        description: 'Counts words in text',
        capabilities: ['text-analysis'],
        inputSchema: [{ name: 'text', type: 'string', description: 'Text to count words in', required: true }],
        outputSchema: [{ name: 'count', type: 'number', description: 'Word count result', required: true }],
        moduleSource: 'export async function execute(args, host) {\n  const words = args.text.split(/\\s+/).filter(Boolean);\n  return { count: words.length };\n}',
        manifestJson: JSON.stringify({
          oauth: [],
          llmUsage: [],
          wasm: [],
          permissions: [{ kind: 'storage', scope: 'cache', description: 'Cache word counts' }],
          sandbox: { isolation: 'standard', maxExecutionMs: 5000, maxMemoryMB: 16, allowedGlobals: [], networkRules: [] },
        }),
      });
      deps.llmProvider = createMockLlmProvider(wordCounterJson);
      const result = await generateSkill(deps, 'Count words in text', []);

      assertSuccess(result);
      expect(result.skillName).toBe('word-counter');

      const packages = await packageRepo.getAll();
      expect(packages.length).toBe(1);
      expect(packages[0].moduleSource).toContain('split');
      expect(packages[0].moduleSource).toContain('\n');
    });

    it('preserves OAuth manifest fields through draft to package', async () => {
      const oauthSkillJson = JSON.stringify({
        name: 'gmail-reader',
        description: 'Reads and classifies emails from Gmail',
        capabilities: ['email-read', 'email-classify'],
        inputSchema: [{ name: 'query', type: 'string', description: 'Search query', required: true }],
        outputSchema: [{ name: 'emails', type: 'array', description: 'Email results', required: true }],
        moduleSource: 'export async function execute(args, host) { const token = await host.oauth.getToken("google"); return { emails: [] }; }',
        manifestJson: JSON.stringify({
          oauth: [{
            providerId: 'google',
            displayName: 'Google Gmail',
            grantType: 'authorization_code',
            authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
            tokenUrl: 'https://oauth2.googleapis.com/token',
            scopes: ['https://www.googleapis.com/auth/gmail.readonly'],
            pkceRequired: true,
            clientIdBinding: 'GOOGLE_CLIENT_ID',
            redirectPath: '/oauth/callback',
          }],
          llmUsage: [{
            purposeId: 'classify-email',
            kind: 'classification',
            description: 'Classify email importance',
            estimatedTokenBudget: 500,
            modelPreference: null,
            temperatureHint: 0.0,
          }],
          wasm: [],
          permissions: [
            { kind: 'network', scope: 'gmail-api', description: 'Access Gmail API' },
            { kind: 'llm', scope: 'classify', description: 'Classify emails' },
            { kind: 'vault', scope: 'google-creds', description: 'Read Google credentials' },
          ],
          sandbox: {
            isolation: 'standard',
            maxExecutionMs: 30000,
            maxMemoryMB: 64,
            allowedGlobals: [],
            networkRules: [
              { urlPattern: 'https://gmail.googleapis.com/*', methods: ['GET'], description: 'Gmail API read' },
            ],
          },
        }),
      });
      deps.llmProvider = createMockLlmProvider(oauthSkillJson);
      const result = await generateSkill(deps, 'Read Gmail', []);

      assertSuccess(result);

      const packages = await packageRepo.getAll();
      const pkg = packages[0];
      expect(pkg.name).toBe('gmail-reader');

      const manifest = pkg.manifest;
      expect(manifest.oauth).toHaveLength(1);
      expect(manifest.oauth![0].providerId).toBe('google');
      expect(manifest.oauth![0].grantType).toBe('authorization_code');
      expect(manifest.oauth![0].pkceRequired).toBe(true);
      expect(manifest.oauth![0].scopes).toContain('https://www.googleapis.com/auth/gmail.readonly');

      expect(manifest.llmUsage).toHaveLength(1);
      expect(manifest.llmUsage![0].purposeId).toBe('classify-email');
      expect(manifest.llmUsage![0].kind).toBe('classification');

      expect(manifest.permissions).toHaveLength(3);

      expect(manifest.sandbox!.networkRules).toHaveLength(1);
      expect(manifest.sandbox!.networkRules[0].urlPattern).toBe('https://gmail.googleapis.com/*');

      // activateSkill no longer registers in the skill registry
      const resolvedPkg = await packageRepo.get(result.skillId);
      expect(resolvedPkg).toBeTruthy();
    });

    it('preserves permissions through draft to package', async () => {
      const permissionsSkillJson = JSON.stringify({
        name: 'secure-notes',
        description: 'Stores encrypted notes using vault',
        capabilities: ['note-storage'],
        inputSchema: [{ name: 'note', type: 'string', description: 'Note content', required: true }],
        outputSchema: [{ name: 'stored', type: 'boolean', description: 'Whether the note was stored', required: true }],
        moduleSource: 'export async function execute(args, host) { const key = await host.vault.resolveBinding("encryption-key"); await host.storage.set("note", args.note); return { stored: true }; }',
        manifestJson: JSON.stringify({
          oauth: [],
          llmUsage: [],
          wasm: [],
          permissions: [
            { kind: 'storage', scope: 'notes', description: 'Store notes locally' },
            { kind: 'vault', scope: 'encryption-key', description: 'Access encryption key' },
          ],
          sandbox: { isolation: 'standard', maxExecutionMs: 5000, maxMemoryMB: 16, allowedGlobals: [], networkRules: [] },
        }),
      });
      deps.llmProvider = createMockLlmProvider(permissionsSkillJson);
      const result = await generateSkill(deps, 'Store secure notes', []);

      assertSuccess(result);

      const packages = await packageRepo.getAll();
      const pkg = packages[0];
      expect(pkg.manifest.permissions).toHaveLength(2);
      expect(pkg.manifest.permissions![0].kind).toBe('storage');
      expect(pkg.manifest.permissions![1].kind).toBe('vault');
      expect(result.skillName).toBe('secure-notes');
    });

    it('passes constraints to LLM user message', async () => {
      await generateSkill(deps, 'Read emails', ['Must use OAuth2', 'Handle rate limits']);

      const generateFn = mockLlm.generateStructuredResponse as ReturnType<typeof vi.fn>;
      const [, messages] = generateFn.mock.calls[0];
      expect(messages[0].content).toContain('Must use OAuth2');
      expect(messages[0].content).toContain('Handle rate limits');
    });

    it('includes tool and skill summaries in system prompt', async () => {
      await generateSkill(deps, 'Test skill', []);

      const generateFn = mockLlm.generateStructuredResponse as ReturnType<typeof vi.fn>;
      const [systemPrompt] = generateFn.mock.calls[0];
      expect(systemPrompt).toContain('Available tools:');
      expect(systemPrompt).toContain('Available skills:');
    });

    it('throws on empty LLM response', async () => {
      const badProvider = createMockLlmProvider(null);
      deps.llmProvider = badProvider;
      await expect(
        generateSkill(deps, 'test skill', []),
      ).rejects.toThrow();
    });

    it('propagates structured output errors', async () => {
      const errorProvider: LlmProvider = {
        ...createMockLlmProvider(),
        generateStructuredResponse: vi.fn(async () => { throw new Error('Failed to parse structured output'); }),
      };
      deps.llmProvider = errorProvider;
      await expect(
        generateSkill(deps, 'test skill', []),
      ).rejects.toThrow(/Failed to parse/);
    });

    // --- Retry mechanism tests ---

    it('retries once on validation failure and succeeds', async () => {
      const badJson = JSON.stringify({
        name: '',
        description: 'Test',
        capabilities: ['test'],
        inputSchema: [],
        outputSchema: [],
        moduleSource: 'export async function execute(args, host) { return {}; }',
      });

      deps.llmProvider = createMockLlmProvider([badJson, VALID_SKILL_RAW_JSON]);

      const result = await generateSkill(deps, 'Count words', []);
      assertSuccess(result);
      expect(result.skillName).toBe('gmail-reader');

      const generateFn = deps.llmProvider.generateStructuredResponse as ReturnType<typeof vi.fn>;
      expect(generateFn).toHaveBeenCalledTimes(2);
    });

    it('throws with detailed errors after retry returns invalid output', async () => {
      const badJson1 = JSON.stringify({
        name: '',
        description: 'Test',
        capabilities: ['test'],
        inputSchema: [],
        outputSchema: [],
        moduleSource: 'export async function execute(args, host) { return {}; }',
      });

      const badJson2 = JSON.stringify({
        name: '',
        description: '',
        capabilities: [],
        inputSchema: [],
        outputSchema: [],
        moduleSource: '',
      });

      deps.llmProvider = createMockLlmProvider([badJson1, badJson2]);

      await expect(generateSkill(deps, 'Test', [])).rejects.toThrow(
        /Skill generation failed after retry/,
      );
    });

    it('retry message includes errors from first attempt', async () => {
      const badJson = JSON.stringify({
        name: '',
        description: 'Test',
        capabilities: ['test'],
        inputSchema: [],
        outputSchema: [],
        moduleSource: 'export async function execute(args, host) { return {}; }',
      });

      deps.llmProvider = createMockLlmProvider([badJson, VALID_SKILL_RAW_JSON]);

      await generateSkill(deps, 'Count words', []);

      const generateFn = deps.llmProvider.generateStructuredResponse as ReturnType<typeof vi.fn>;
      const retryCall = generateFn.mock.calls[1];
      const retryMessages = retryCall[1];
      const errorMessage = retryMessages[retryMessages.length - 1].content;

      expect(errorMessage).toContain('Missing or invalid "name"');
      expect(errorMessage).toContain('fix these issues');
    });

    it('does not retry when first attempt succeeds', async () => {
      deps.llmProvider = createMockLlmProvider(VALID_SKILL_RAW_JSON);

      await generateSkill(deps, 'Count words', []);

      const generateFn = deps.llmProvider.generateStructuredResponse as ReturnType<typeof vi.fn>;
      expect(generateFn).toHaveBeenCalledTimes(1);
    });

    // --- End-to-end with complex module code ---

    it('preserves multi-line module code end-to-end', async () => {
      const templateSkillJson = JSON.stringify({
        name: 'template-skill',
        description: 'Skill with complex code',
        capabilities: ['test'],
        inputSchema: [],
        outputSchema: [{ name: 'result', type: 'string', description: 'Result value', required: true }],
        moduleSource: 'export async function execute(args, host) {\n  const name = "world";\n  return { result: name };\n}',
        manifestJson: JSON.stringify({
          oauth: [],
          llmUsage: [],
          wasm: [],
          permissions: [],
          sandbox: { isolation: 'standard', maxExecutionMs: 5000, maxMemoryMB: 16, allowedGlobals: [], networkRules: [] },
        }),
      });
      deps.llmProvider = createMockLlmProvider(templateSkillJson);

      const result = await generateSkill(deps, 'Complex skill', []);
      assertSuccess(result);
      expect(result.skillName).toBe('template-skill');

      const packages = await packageRepo.getAll();
      const pkg = packages[0];
      expect(pkg.moduleSource).toContain('execute');
      expect(pkg.moduleSource).toContain('\n');
    });

    // --- OAuth enrichment tests ---

    it('enriches incomplete OAuth from known provider registry and succeeds', async () => {
      const incompleteGithubJson = JSON.stringify({
        name: 'github-issues',
        description: 'Lists GitHub issues',
        capabilities: ['github-issues'],
        inputSchema: [{ name: 'repo', type: 'string', description: 'Repository identifier', required: true }],
        outputSchema: [{ name: 'issues', type: 'array', description: 'List of issues', required: true }],
        moduleSource: 'export async function execute(args, host) { const token = await host.oauth.getToken("github"); return { issues: [] }; }',
        manifestJson: JSON.stringify({
          oauth: [{ providerId: 'github', scopes: ['repo'] }],
          llmUsage: [],
          wasm: [],
          permissions: [
            { kind: 'network', scope: 'github-api', description: 'Access GitHub API' },
            { kind: 'vault', scope: 'github-creds', description: 'Read GitHub credentials' },
          ],
          sandbox: {
            isolation: 'standard',
            maxExecutionMs: 30000,
            maxMemoryMB: 64,
            allowedGlobals: [],
            networkRules: [
              { urlPattern: 'https://api.github.com/*', methods: ['GET'], description: 'GitHub API read' },
            ],
          },
        }),
      });
      deps.llmProvider = createMockLlmProvider(incompleteGithubJson);
      const result = await generateSkill(deps, 'List GitHub issues', []);

      assertSuccess(result);
      expect(result.skillName).toBe('github-issues');

      const packages = await packageRepo.getAll();
      const pkg = packages[0];
      expect(pkg.manifest.oauth).toHaveLength(1);
      expect(pkg.manifest.oauth![0].providerId).toBe('github');
      expect(pkg.manifest.oauth![0].authorizationUrl).toBe('https://github.com/login/oauth/authorize');
      expect(pkg.manifest.oauth![0].tokenUrl).toBe('https://github.com/login/oauth/access_token');
      expect(pkg.manifest.oauth![0].scopes).toEqual(['repo']);
      expect(pkg.manifest.oauth![0].clientIdBinding).toBeTruthy();
      expect(pkg.manifest.oauth![0].redirectPath).toBeTruthy();
    });

    it('returns needs_user_input when provider is unknown and OAuth is incomplete', async () => {
      const unknownOAuthJson = JSON.stringify({
        name: 'acme-reader',
        description: 'Reads data from Acme API',
        capabilities: ['acme-read'],
        inputSchema: [{ name: 'query', type: 'string', description: 'Query parameter', required: true }],
        outputSchema: [{ name: 'data', type: 'array', description: 'Data results', required: true }],
        moduleSource: 'export async function execute(args, host) { const token = await host.oauth.getToken("acme-corp"); return { data: [] }; }',
        manifestJson: JSON.stringify({
          oauth: [{ providerId: 'acme-corp' }],
          llmUsage: [],
          wasm: [],
          permissions: [
            { kind: 'network', scope: 'acme-api', description: 'Access Acme API' },
          ],
          sandbox: {
            isolation: 'standard',
            maxExecutionMs: 30000,
            maxMemoryMB: 64,
            allowedGlobals: [],
            networkRules: [
              { urlPattern: 'https://api.acme.com/*', methods: ['GET'], description: 'Acme API read' },
            ],
          },
        }),
      });
      deps.llmProvider = createMockLlmProvider(unknownOAuthJson);
      const result = await generateSkill(deps, 'Read Acme data', []);

      expect(result.status).toBe('needs_user_input');
      if (result.status === 'needs_user_input') {
        expect(result.missingOAuthFields['acme-corp']).toBeDefined();
        expect(result.missingOAuthFields['acme-corp'].length).toBeGreaterThan(0);
        expect(result.missingOAuthFields['acme-corp']).toContain('authorizationUrl');
        expect(result.missingOAuthFields['acme-corp']).toContain('tokenUrl');
        expect(result.questions.length).toBeGreaterThan(0);
        expect(result.partialContext).toBeDefined();
        expect(result.partialContext.name).toBe('acme-reader');
      }
    });

    it('returns needs_user_input with human-readable questions', async () => {
      const unknownOAuthJson = JSON.stringify({
        name: 'acme-reader',
        description: 'Reads data from Acme API',
        capabilities: ['acme-read'],
        inputSchema: [{ name: 'query', type: 'string', description: 'Query parameter', required: true }],
        outputSchema: [{ name: 'data', type: 'array', description: 'Data results', required: true }],
        moduleSource: 'export async function execute(args, host) { const token = await host.oauth.getToken("acme-corp"); return { data: [] }; }',
        manifestJson: JSON.stringify({
          oauth: [{ providerId: 'acme-corp' }],
          llmUsage: [],
          wasm: [],
          permissions: [{ kind: 'network', scope: 'acme-api', description: 'Access Acme API' }],
          sandbox: { isolation: 'standard', maxExecutionMs: 30000, maxMemoryMB: 64, allowedGlobals: [], networkRules: [{ urlPattern: 'https://api.acme.com/*', methods: ['GET'], description: 'Acme API read' }] },
        }),
      });
      deps.llmProvider = createMockLlmProvider(unknownOAuthJson);
      const result = await generateSkill(deps, 'Read Acme data', []);

      expect(result.status).toBe('needs_user_input');
      if (result.status === 'needs_user_input') {
        const questionTexts = result.questions.join(' ');
        expect(questionTexts).toMatch(/authorization/i);
        expect(questionTexts).toMatch(/token/i);
      }
    });

    it('does not retry LLM when only OAuth fields are missing', async () => {
      const unknownOAuthJson = JSON.stringify({
        name: 'acme-reader',
        description: 'Reads data from Acme API',
        capabilities: ['acme-read'],
        inputSchema: [{ name: 'query', type: 'string', description: 'Query parameter', required: true }],
        outputSchema: [{ name: 'data', type: 'array', description: 'Data results', required: true }],
        moduleSource: 'export async function execute(args, host) { const token = await host.oauth.getToken("acme-corp"); return { data: [] }; }',
        manifestJson: JSON.stringify({
          oauth: [{ providerId: 'acme-corp' }],
          llmUsage: [],
          wasm: [],
          permissions: [{ kind: 'network', scope: 'acme-api', description: 'Access Acme API' }],
          sandbox: { isolation: 'standard', maxExecutionMs: 30000, maxMemoryMB: 64, allowedGlobals: [], networkRules: [{ urlPattern: 'https://api.acme.com/*', methods: ['GET'], description: 'Acme API read' }] },
        }),
      });
      deps.llmProvider = createMockLlmProvider(unknownOAuthJson);
      await generateSkill(deps, 'Read Acme data', []);

      const generateFn = deps.llmProvider.generateStructuredResponse as ReturnType<typeof vi.fn>;
      // Should only call LLM once — no blind retry for OAuth gaps
      expect(generateFn).toHaveBeenCalledTimes(1);
    });

    it('retries LLM for non-OAuth errors even if OAuth errors also exist', async () => {
      // First response has both a missing name AND unknown OAuth provider
      const badWithOAuth = JSON.stringify({
        name: '',
        description: 'Bad skill',
        capabilities: ['test'],
        inputSchema: [],
        outputSchema: [],
        moduleSource: 'export async function execute(args, host) { return {}; }',
        manifestJson: JSON.stringify({
          oauth: [{ providerId: 'unknown-thing' }],
          llmUsage: [],
          wasm: [],
          permissions: [],
          sandbox: { isolation: 'standard', maxExecutionMs: 5000, maxMemoryMB: 16, allowedGlobals: [], networkRules: [] },
        }),
      });

      deps.llmProvider = createMockLlmProvider([badWithOAuth, VALID_SKILL_RAW_JSON]);
      const result = await generateSkill(deps, 'Test', []);

      // Should retry for the non-OAuth error (missing name)
      const generateFn = deps.llmProvider.generateStructuredResponse as ReturnType<typeof vi.fn>;
      expect(generateFn).toHaveBeenCalledTimes(2);
      assertSuccess(result);
    });
  });

  // --- generateSkillWithContext ---

  describe('generateSkillWithContext', () => {
    it('merges user-provided OAuth data and succeeds', async () => {
      // Start with the partial context from an unknown provider
      const parsed = parseDelimitedResponse(DELIMITED_OAUTH_UNKNOWN_PROVIDER)!;

      const result = await generateSkillWithContext(deps, parsed, {
        'acme-corp': {
          displayName: 'Acme Corp',
          grantType: 'authorization_code',
          authorizationUrl: 'https://auth.acme.com/authorize',
          tokenUrl: 'https://auth.acme.com/token',
          scopes: ['read:data'],
          pkceRequired: false,
          clientIdBinding: 'ACME_CLIENT_ID',
          redirectPath: '/oauth/callback/acme',
        },
      });

      assertSuccess(result);
      expect(result.skillName).toBe('acme-reader');

      const packages = await packageRepo.getAll();
      const pkg = packages[0];
      expect(pkg.manifest.oauth![0].authorizationUrl).toBe('https://auth.acme.com/authorize');
      expect(pkg.manifest.oauth![0].tokenUrl).toBe('https://auth.acme.com/token');
      expect(pkg.manifest.oauth![0].scopes).toEqual(['read:data']);
    });

    it('returns error when user data is still insufficient', async () => {
      const parsed = parseDelimitedResponse(DELIMITED_OAUTH_UNKNOWN_PROVIDER)!;

      // Only provide partial data — still missing tokenUrl, scopes, etc.
      const result = await generateSkillWithContext(deps, parsed, {
        'acme-corp': {
          authorizationUrl: 'https://auth.acme.com/authorize',
        },
      });

      expect(result.status).toBe('needs_user_input');
    });
  });

  // --- buildGenerationSystemPrompt ---

  describe('buildGenerationSystemPrompt', () => {
    it('includes tool names in prompt', () => {
      const prompt = buildGenerationSystemPrompt(
        [{ name: 'my_tool', description: 'Does things' }],
        [],
      );
      expect(prompt).toContain('my_tool');
      expect(prompt).toContain('Does things');
    });

    it('includes skill names in prompt', () => {
      const prompt = buildGenerationSystemPrompt(
        [],
        [{ name: 'existing-skill', description: 'Already installed' }],
      );
      expect(prompt).toContain('existing-skill');
      expect(prompt).toContain('Already installed');
    });

    it('shows (none) when no tools or skills available', () => {
      const prompt = buildGenerationSystemPrompt([], []);
      expect(prompt).toContain('(none)');
    });

    it('includes manifest field schemas for OAuth, llmUsage, permissions', () => {
      const prompt = buildGenerationSystemPrompt([], []);
      expect(prompt).toContain('providerId');
      expect(prompt).toContain('authorizationUrl');
      expect(prompt).toContain('tokenUrl');
      expect(prompt).toContain('purposeId');
      expect(prompt).toContain('estimatedTokenBudget');
      expect(prompt).toContain('urlPattern');
    });

    it('includes concrete examples in the prompt', () => {
      const prompt = buildGenerationSystemPrompt([], []);
      expect(prompt).toContain('word-counter');
      expect(prompt).toContain('gmail-reader');
      expect(prompt).toContain('text-summarizer');
    });

    it('includes OAuth rules about not guessing URLs', () => {
      const prompt = buildGenerationSystemPrompt([], []);
      expect(prompt).toContain('built-in registry');
      expect(prompt).toContain('Never output empty strings or placeholder URLs');
    });

    it('does not hardcode provider URLs in the prompt instructions (only in examples)', () => {
      const prompt = buildGenerationSystemPrompt([], []);
      // The OAUTH RULES section should not contain provider-specific URLs
      const oauthRulesSection = prompt.split('OAUTH RULES:')[1]?.split('`')[0] ?? '';
      expect(oauthRulesSection).not.toContain('accounts.google.com');
      expect(oauthRulesSection).not.toContain('github.com/login');
    });
  });

  describe('buildManifestFromParsed', () => {
    it('infers requiredBindings from OAuth when LLM omits them', () => {
      const parsed = parseDelimitedResponse(VALID_DELIMITED_OAUTH)!;
      // Clear any requiredBindings the LLM might have set
      parsed.manifest.requiredBindings = undefined as unknown as [];
      const manifest = buildManifestFromParsed(parsed);
      expect(manifest.requiredBindings).toBeDefined();
      expect(manifest.requiredBindings!.length).toBeGreaterThanOrEqual(2);
      const scopes = manifest.requiredBindings!.map((b) => b.scope);
      expect(scopes.some((s) => s.includes('client_id') || s.includes('CLIENT_ID'))).toBe(true);
      expect(scopes.some((s) => s.includes('client_secret') || s.includes('CLIENT_SECRET'))).toBe(true);
    });

    it('preserves LLM-generated requiredBindings when present', () => {
      const parsed = parseDelimitedResponse(VALID_DELIMITED_OAUTH)!;
      parsed.manifest.requiredBindings = [
        { name: 'My Key', scope: 'my_api_key', description: 'API key', required: true },
      ];
      const manifest = buildManifestFromParsed(parsed);
      expect(manifest.requiredBindings).toHaveLength(1);
      expect(manifest.requiredBindings![0].scope).toBe('my_api_key');
    });

    it('does not infer bindings when no OAuth is present', () => {
      const parsed = parseDelimitedResponse(VALID_DELIMITED_SIMPLE)!;
      const manifest = buildManifestFromParsed(parsed);
      expect(manifest.requiredBindings).toEqual([]);
    });

    it('sets clientSecretBinding on OAuth entries when LLM omits it', () => {
      const parsed = parseDelimitedResponse(VALID_DELIMITED_OAUTH)!;
      // The fixture has no clientSecretBinding
      expect(parsed.manifest.oauth![0].clientSecretBinding).toBeUndefined();
      parsed.manifest.requiredBindings = undefined as unknown as [];
      const manifest = buildManifestFromParsed(parsed);
      expect(manifest.oauth![0].clientSecretBinding).toBe('google_client_secret');
    });

    it('preserves explicit clientSecretBinding if LLM provided one', () => {
      const parsed = parseDelimitedResponse(VALID_DELIMITED_OAUTH)!;
      parsed.manifest.oauth![0].clientSecretBinding = 'MY_CUSTOM_SECRET';
      const manifest = buildManifestFromParsed(parsed);
      expect(manifest.oauth![0].clientSecretBinding).toBe('MY_CUSTOM_SECRET');
    });

    it('sets clientSecretBinding even when LLM provides requiredBindings', () => {
      const parsed = parseDelimitedResponse(VALID_DELIMITED_OAUTH)!;
      // LLM provided requiredBindings, so the inference block is skipped
      parsed.manifest.requiredBindings = [
        { name: 'Google Client ID', scope: 'GOOGLE_CLIENT_ID', description: 'Client ID', required: true },
        { name: 'Google Client Secret', scope: 'GOOGLE_CLIENT_SECRET', description: 'Client Secret', required: true },
      ];
      const manifest = buildManifestFromParsed(parsed);
      expect(manifest.oauth![0].clientSecretBinding).toBe('google_client_secret');
    });

    it('prompt includes requiredBindings documentation', () => {
      const prompt = buildGenerationSystemPrompt([], []);
      expect(prompt).toContain('requiredBindings');
      expect(prompt).toContain('host.vault.resolveBinding');
    });
  });
});
