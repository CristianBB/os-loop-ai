import type {
  LlmProvider,
  NormalizedMessage,
  SkillManifest,
  SkillOAuthDefinition,
  SkillRequiredBinding,
  UUIDv7,
  IsoDateString,
} from '@/types';
import type { SkillPackageRepository, SkillDefinitionRepository, SkillVersionRepository, SkillInstanceRepository, TransactionRunner } from '@/lib/db/repositories/interfaces';
import type { SkillRegistry } from './skill-registry';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import { SKILL_OUTPUT_SCHEMA, paramArrayToJsonSchema } from './skill-output-schema';
import type { SchemaParamDefinition } from './skill-output-schema';
import { createDraft } from './skill-authoring-service';
import { activateSkill } from './skill-lifecycle-service';
import { createSkillDefinition } from './skill-definition-service';
import { publishSkillVersion } from './skill-version-service';
import { createSkillInstance } from './skill-instance-service';
import type { SecretBindingRepository } from '@/lib/db/repositories/interfaces';
import { enrichOAuthDefinition, buildOAuthQuestions } from './oauth-provider-resolution-service';
import { normalizeManifest } from '@/lib/skills/manifest-normalizer';

export interface SkillGenerationDeps {
  llmProvider: LlmProvider;
  packageRepo: SkillPackageRepository;
  skillRegistry: SkillRegistry;
  toolRegistry: ToolRegistry;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export interface NewSkillGenerationDeps {
  llmProvider: LlmProvider;
  definitionRepo: SkillDefinitionRepository;
  versionRepo: SkillVersionRepository;
  instanceRepo: SkillInstanceRepository;
  secretBindingRepo: SecretBindingRepository;
  skillRegistry: SkillRegistry;
  toolRegistry: ToolRegistry;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  transactionRunner: TransactionRunner;
}

export type SkillGenerationStatus = 'success' | 'needs_user_input' | 'error';

export type SkillGenerationResult =
  | { status: 'success'; skillId: UUIDv7; skillName: string }
  | {
      status: 'needs_user_input';
      missingOAuthFields: Record<string, string[]>;
      questions: string[];
      partialContext: ParsedSkillOutput;
    }
  | { status: 'error'; error: string };

export interface ParsedSkillOutput {
  name: string;
  description: string;
  capabilities: string[];
  inputSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown>;
  moduleSource: string;
  manifest: Partial<SkillManifest>;
}

/**
 * Normalises the structured-output response into a ParsedSkillOutput.
 *
 * The schema asks the LLM to return inputSchema / outputSchema as arrays
 * of {name, type, description, required} (because structured-output mode
 * forbids dynamic-key objects). This function detects that shape and
 * converts to standard JSON Schema objects. If the values are already
 * objects (e.g. from the text-parsing fallback path), they pass through.
 */
function parseManifestField(raw: Record<string, unknown>): Partial<SkillManifest> {
  if (typeof raw.manifestJson === 'string' && raw.manifestJson.trim().length > 0) {
    return JSON.parse(raw.manifestJson) as Partial<SkillManifest>;
  }
  if (raw.manifest && typeof raw.manifest === 'object') {
    return raw.manifest as Partial<SkillManifest>;
  }
  return {};
}

export function normaliseStructuredOutput(raw: Record<string, unknown>): ParsedSkillOutput {
  const coerce = (val: unknown): Record<string, unknown> => {
    if (Array.isArray(val)) return paramArrayToJsonSchema(val as SchemaParamDefinition[]);
    if (val && typeof val === 'object') return val as Record<string, unknown>;
    return { type: 'object', properties: {}, required: [] };
  };
  return {
    name: raw.name as string,
    description: raw.description as string,
    capabilities: raw.capabilities as string[],
    inputSchema: coerce(raw.inputSchema),
    outputSchema: coerce(raw.outputSchema),
    moduleSource: raw.moduleSource as string,
    manifest: parseManifestField(raw),
  };
}

export function buildGenerationSystemPrompt(
  toolSummaries: Array<{ name: string; description: string }>,
  skillSummaries: Array<{ name: string; description: string }>,
): string {
  const toolList = toolSummaries.length > 0
    ? toolSummaries.map((t) => `  - ${t.name}: ${t.description}`).join('\n')
    : '  (none)';

  const skillList = skillSummaries.length > 0
    ? skillSummaries.map((s) => `  - ${s.name}: ${s.description}`).join('\n')
    : '  (none)';

  return `You are a skill generator for OS Loop AI. Your task is to produce a real TypeScript skill module that runs in the user's browser.

EXECUTION ENVIRONMENT:
- Skills execute in a browser-safe sandbox
- No access to Node.js APIs, filesystem, or process
- No access to window, document, or DOM unless explicitly granted
- All external operations go through governed host capabilities

HOST CAPABILITIES (injected as 'host' parameter):
- host.llm.complete({ purposeId, systemPrompt, messages, temperature?, maxTokens? }) — Make governed LLM calls. purposeId must match a declared llmUsage entry.
- host.vault.resolveBinding(bindingName) — Resolve a declared credential binding to its plaintext value.
- host.network.fetch(url, init?) — Governed fetch, only allowed URLs per manifest networkRules.
- host.storage.get/set/delete/list — Scoped key-value storage for the skill.
- host.events.emitProgress(progress, message) — Emit progress events.
- host.tools.registerTool(definition, handler) — Register a tool the LLM can call.
- host.tools.callTool(name, args) — Call another registered tool.
- host.oauth.authorize(providerId) — Initiate browser OAuth flow.
- host.oauth.getToken(providerId) — Get current token (auto-refreshes if expired).
- host.wasm.instantiate(moduleId) — Instantiate a declared WASM module.
- host.log.debug/info/warn/error — Structured logging.

SKILL MODULE FORMAT:
The module must export an 'execute' function:

export async function execute(
  args: Record<string, unknown>,
  host: SkillHostCapabilities,
): Promise<unknown> {
  // Implementation here
}

Available tools:
${toolList}

Available skills:
${skillList}

RESPONSE FORMAT:
You MUST respond with a JSON object containing the complete skill definition. The response is schema-constrained so you must produce valid JSON matching the expected structure.

The JSON object must have these fields:
{
  "name": "kebab-case-skill-name",
  "description": "What the skill does",
  "capabilities": ["capability-tag"],
  "inputSchema": [{ "name": "paramName", "type": "string", "description": "What it is", "required": true }],
  "outputSchema": [{ "name": "resultName", "type": "string", "description": "What it returns", "required": true }],
  "moduleSource": "The full raw TypeScript source code as a string",
  "manifestJson": "{ \\"oauth\\": [], \\"llmUsage\\": [], \\"wasm\\": [], \\"permissions\\": [], \\"requiredBindings\\": [], \\"sandbox\\": { \\"isolation\\": \\"standard\\", \\"maxExecutionMs\\": 30000, \\"maxMemoryMB\\": 64, \\"allowedGlobals\\": [], \\"networkRules\\": [] }, \\"executionMode\\": \\"declarative\\", \\"supportedPlatforms\\": [], \\"bridgeRequirement\\": \\"never\\", \\"workspaceSupport\\": \\"none\\", \\"workspaceSchemaVersion\\": null, \\"longRunningSupport\\": \\"none\\", \\"userInputSupport\\": false, \\"artifactVersioningSupport\\": false, \\"compatibilityRequirements\\": [], \\"agenticConfig\\": { \\"enabled\\": false, \\"requiresWorkspace\\": false, \\"supportsBackgroundExecution\\": false, \\"supportsRoleBasedExecution\\": false, \\"maxStepsPerRun\\": null, \\"defaultStepBudget\\": null } }"
}

The "moduleSource" field must contain the complete TypeScript module source code as a JSON string value.
The "manifestJson" field must contain the manifest as a JSON string value (not a raw object). Ensure the JSON inside is valid and properly escaped.

MANIFEST FIELD SCHEMAS:

oauth entry (when the skill needs OAuth):
{
  "providerId": "google",
  "displayName": "Google Gmail",
  "grantType": "authorization_code",
  "authorizationUrl": "https://accounts.google.com/o/oauth2/v2/auth",
  "tokenUrl": "https://oauth2.googleapis.com/token",
  "scopes": ["https://www.googleapis.com/auth/gmail.readonly"],
  "pkceRequired": true,
  "clientIdBinding": "GOOGLE_CLIENT_ID",
  "redirectPath": "/oauth/callback"
}

llmUsage entry (when the skill calls host.llm.complete):
{
  "purposeId": "classify-email",
  "kind": "classification",
  "description": "Classify email importance",
  "estimatedTokenBudget": 500,
  "modelPreference": null,
  "temperatureHint": 0.0
}
kind must be one of: classification, generation, extraction, summarization, analysis, structured-output, custom

permissions entry:
{
  "kind": "network",
  "scope": "gmail-api",
  "description": "Access Gmail API endpoints"
}
kind must be one of: network, storage, vault, conversation, llm, browser, wasm, filesystem

sandbox.networkRules entry (when the skill calls host.network.fetch):
{
  "urlPattern": "https://gmail.googleapis.com/*",
  "methods": ["GET"],
  "description": "Read Gmail API"
}

requiredBindings entry (when the skill uses host.vault.resolveBinding or needs OAuth client credentials):
{
  "name": "Google Client ID",
  "scope": "google_client_id",
  "description": "OAuth Client ID for Google APIs",
  "required": true
}
Every host.vault.resolveBinding(scope) call must have a matching requiredBindings entry with that scope.
When using OAuth, include requiredBindings for client_id and client_secret (scope should match the clientIdBinding in the oauth entry, plus a corresponding client_secret binding).

EXAMPLES:

Example 1 — Simple skill (no OAuth, no LLM):
{
  "name": "word-counter",
  "description": "Counts words in text",
  "capabilities": ["text-analysis"],
  "inputSchema": [{ "name": "text", "type": "string", "description": "Text to count words in", "required": true }],
  "outputSchema": [{ "name": "count", "type": "number", "description": "Number of words", "required": true }],
  "moduleSource": "export async function execute(args, host) {\\n  const text = args.text;\\n  const words = text.split(/\\\\s+/).filter(Boolean);\\n  const count = words.length;\\n  await host.storage.set(\\"last-count\\", String(count));\\n  return { count };\\n}",
  "manifestJson": "{ \\"oauth\\": [], \\"llmUsage\\": [], \\"wasm\\": [], \\"permissions\\": [{ \\"kind\\": \\"storage\\", \\"scope\\": \\"cache\\", \\"description\\": \\"Cache word counts\\" }], \\"requiredBindings\\": [], \\"sandbox\\": { \\"isolation\\": \\"standard\\", \\"maxExecutionMs\\": 5000, \\"maxMemoryMB\\": 16, \\"allowedGlobals\\": [], \\"networkRules\\": [] }, \\"executionMode\\": \\"declarative\\", \\"supportedPlatforms\\": [], \\"bridgeRequirement\\": \\"never\\", \\"workspaceSupport\\": \\"none\\", \\"workspaceSchemaVersion\\": null, \\"longRunningSupport\\": \\"none\\", \\"userInputSupport\\": false, \\"artifactVersioningSupport\\": false, \\"compatibilityRequirements\\": [], \\"agenticConfig\\": { \\"enabled\\": false, \\"requiresWorkspace\\": false, \\"supportsBackgroundExecution\\": false, \\"supportsRoleBasedExecution\\": false, \\"maxStepsPerRun\\": null, \\"defaultStepBudget\\": null } }"
}

Example 2 — OAuth + network + LLM skill:
{
  "name": "gmail-reader",
  "description": "Reads and classifies emails from Gmail",
  "capabilities": ["email-read", "email-classify"],
  "inputSchema": [{ "name": "query", "type": "string", "description": "Gmail search query", "required": true }, { "name": "maxResults", "type": "number", "description": "Maximum emails to return", "required": false }],
  "outputSchema": [{ "name": "emails", "type": "array", "description": "Classified email list", "required": true }],
  "moduleSource": "export async function execute(args, host) {\\n  const token = await host.oauth.getToken(\\"google\\");\\n  const maxResults = args.maxResults ?? 10;\\n  const url = \\\"https://gmail.googleapis.com/gmail/v1/users/me/messages?q=\\\" + encodeURIComponent(args.query) + \\"&maxResults=\\" + maxResults;\\n  const response = await host.network.fetch(url, {\\n    headers: { Authorization: \\"Bearer \\" + token },\\n  });\\n  const data = await response.json();\\n  const messages = data.messages ?? [];\\n\\n  const classified = [];\\n  for (const msg of messages) {\\n    const classification = await host.llm.complete({\\n      purposeId: \\"classify-email\\",\\n      systemPrompt: \\"Classify this email as important, normal, or low-priority. Respond with one word.\\",\\n      messages: [{ role: \\"user\\", content: msg.id }],\\n      temperature: 0.0,\\n    });\\n    classified.push({ id: msg.id, priority: classification });\\n  }\\n\\n  return { emails: classified };\\n}",
  "manifestJson": "{ \\"oauth\\": [{ \\"providerId\\": \\"google\\", \\"displayName\\": \\"Google Gmail\\", \\"grantType\\": \\"authorization_code\\", \\"authorizationUrl\\": \\"https://accounts.google.com/o/oauth2/v2/auth\\", \\"tokenUrl\\": \\"https://oauth2.googleapis.com/token\\", \\"scopes\\": [\\"https://www.googleapis.com/auth/gmail.readonly\\"], \\"pkceRequired\\": true, \\"clientIdBinding\\": \\"GOOGLE_CLIENT_ID\\", \\"clientSecretBinding\\": \\"GOOGLE_CLIENT_SECRET\\", \\"redirectPath\\": \\"/oauth/callback\\" }], \\"llmUsage\\": [{ \\"purposeId\\": \\"classify-email\\", \\"kind\\": \\"classification\\", \\"description\\": \\"Classify email importance\\", \\"estimatedTokenBudget\\": 500, \\"modelPreference\\": null, \\"temperatureHint\\": 0.0 }], \\"wasm\\": [], \\"permissions\\": [{ \\"kind\\": \\"network\\", \\"scope\\": \\"gmail-api\\", \\"description\\": \\"Access Gmail API\\" }, { \\"kind\\": \\"llm\\", \\"scope\\": \\"classify\\", \\"description\\": \\"Classify emails\\" }, { \\"kind\\": \\"vault\\", \\"scope\\": \\"google-creds\\", \\"description\\": \\"Read Google OAuth credentials\\" }], \\"requiredBindings\\": [{ \\"name\\": \\"Google Client ID\\", \\"scope\\": \\"GOOGLE_CLIENT_ID\\", \\"description\\": \\"OAuth Client ID for Google APIs\\", \\"required\\": true }, { \\"name\\": \\"Google Client Secret\\", \\"scope\\": \\"GOOGLE_CLIENT_SECRET\\", \\"description\\": \\"OAuth Client Secret for Google APIs\\", \\"required\\": true }], \\"sandbox\\": { \\"isolation\\": \\"standard\\", \\"maxExecutionMs\\": 30000, \\"maxMemoryMB\\": 64, \\"allowedGlobals\\": [], \\"networkRules\\": [{ \\"urlPattern\\": \\"https://gmail.googleapis.com/*\\", \\"methods\\": [\\"GET\\"], \\"description\\": \\"Gmail API read access\\" }] }, \\"executionMode\\": \\"declarative\\", \\"supportedPlatforms\\": [], \\"bridgeRequirement\\": \\"never\\", \\"workspaceSupport\\": \\"none\\", \\"workspaceSchemaVersion\\": null, \\"longRunningSupport\\": \\"none\\", \\"userInputSupport\\": false, \\"artifactVersioningSupport\\": false, \\"compatibilityRequirements\\": [], \\"agenticConfig\\": { \\"enabled\\": false, \\"requiresWorkspace\\": false, \\"supportsBackgroundExecution\\": false, \\"supportsRoleBasedExecution\\": false, \\"maxStepsPerRun\\": null, \\"defaultStepBudget\\": null } }"
}

Example 3 — LLM-only skill (no OAuth, no network):
{
  "name": "text-summarizer",
  "description": "Summarizes text using LLM",
  "capabilities": ["text-summarization"],
  "inputSchema": [{ "name": "text", "type": "string", "description": "Text to summarize", "required": true }, { "name": "maxLength", "type": "number", "description": "Maximum summary length in characters", "required": false }],
  "outputSchema": [{ "name": "summary", "type": "string", "description": "Summarized text", "required": true }],
  "moduleSource": "export async function execute(args, host) {\\n  const maxLength = args.maxLength ?? 200;\\n  const result = await host.llm.complete({\\n    purposeId: \\"summarize\\",\\n    systemPrompt: \\"Summarize the following text in at most \\" + maxLength + \\" characters.\\",\\n    messages: [{ role: \\"user\\", content: args.text }],\\n    temperature: 0.3,\\n  });\\n  return { summary: result };\\n}",
  "manifestJson": "{ \\"oauth\\": [], \\"llmUsage\\": [{ \\"purposeId\\": \\"summarize\\", \\"kind\\": \\"summarization\\", \\"description\\": \\"Summarize user-provided text\\", \\"estimatedTokenBudget\\": 2000, \\"modelPreference\\": null, \\"temperatureHint\\": 0.3 }], \\"wasm\\": [], \\"permissions\\": [{ \\"kind\\": \\"llm\\", \\"scope\\": \\"summarize\\", \\"description\\": \\"Use LLM for summarization\\" }], \\"requiredBindings\\": [], \\"sandbox\\": { \\"isolation\\": \\"standard\\", \\"maxExecutionMs\\": 30000, \\"maxMemoryMB\\": 32, \\"allowedGlobals\\": [], \\"networkRules\\": [] }, \\"executionMode\\": \\"declarative\\", \\"supportedPlatforms\\": [], \\"bridgeRequirement\\": \\"never\\", \\"workspaceSupport\\": \\"none\\", \\"workspaceSchemaVersion\\": null, \\"longRunningSupport\\": \\"none\\", \\"userInputSupport\\": false, \\"artifactVersioningSupport\\": false, \\"compatibilityRequirements\\": [], \\"agenticConfig\\": { \\"enabled\\": false, \\"requiresWorkspace\\": false, \\"supportsBackgroundExecution\\": false, \\"supportsRoleBasedExecution\\": false, \\"maxStepsPerRun\\": null, \\"defaultStepBudget\\": null } }"
}

CRITICAL RULES:
- Skills are real TypeScript modules, not declarative step arrays or workflow DSL
- No Node.js APIs (fs, path, process, child_process, etc.)
- Every host.llm.complete() call must have a purposeId that matches an llmUsage entry in manifestJson
- Every host.network.fetch() URL must match a sandbox.networkRules entry in manifestJson
- Every host.oauth call must reference an oauth entry in manifestJson
- No hardcoded secrets — use host.vault.resolveBinding(scope) and declare each scope in requiredBindings within manifestJson
- When using OAuth, always declare requiredBindings for the OAuth client_id and client_secret
- The module code goes in the "moduleSource" field as a JSON string value with proper escaping
- The manifest goes in the "manifestJson" field as a JSON string value with proper escaping

OAUTH RULES:
- If you are unsure of the exact OAuth authorization URL or token URL for a provider, include only the providerId and leave authorizationUrl and tokenUrl empty. The system has a built-in registry that can resolve well-known OAuth providers (Google, GitHub, Microsoft, Slack, Spotify, Dropbox, Discord, LinkedIn, Notion, Atlassian, Zoom, Stripe, Twitch, Twitter/X, Facebook) automatically.
- Never output empty strings or placeholder URLs for OAuth fields. Either provide the correct, known URL or omit the field entirely.
- If any required OAuth fields are unknown, do not guess. Leave them out and rely on the system to request missing information.
- Every permission entry must have a non-empty "scope" field.
- Every OAuth entry must have a non-empty "scopes" array with at least one valid scope.`;
}

export function parseDelimitedResponse(text: string): ParsedSkillOutput | null {
  const metaStart = text.indexOf('---SKILL_META---');
  const moduleStart = text.indexOf('---SKILL_MODULE---');
  const endMarker = text.indexOf('---END_SKILL---');

  if (metaStart === -1 || moduleStart === -1 || endMarker === -1) {
    return null;
  }
  if (!(metaStart < moduleStart && moduleStart < endMarker)) {
    return null;
  }

  const rawMeta = text.slice(metaStart + '---SKILL_META---'.length, moduleStart).trim();
  const moduleSource = text.slice(moduleStart + '---SKILL_MODULE---'.length, endMarker).trim();

  const meta = JSON.parse(extractJsonFromMeta(rawMeta));

  return {
    name: meta.name,
    description: meta.description,
    capabilities: meta.capabilities,
    inputSchema: meta.inputSchema,
    outputSchema: meta.outputSchema,
    moduleSource,
    manifest: meta.manifest ?? {},
  };
}

/**
 * Extract a clean JSON string from the meta section, handling common LLM quirks:
 * - Markdown fences wrapping the JSON
 * - Prose/explanation text before the JSON object
 * - Trailing commas in JSON (common LLM mistake)
 */
function extractJsonFromMeta(raw: string): string {
  let text = raw;

  // Strip markdown fences if present
  const fenceMatch = text.match(/```(?:json)?\s*\n?([\s\S]*?)```/);
  if (fenceMatch) {
    text = fenceMatch[1].trim();
  }

  // If the text doesn't start with '{', find the first '{' (LLM may add prose before JSON)
  if (!text.startsWith('{')) {
    const firstBrace = text.indexOf('{');
    if (firstBrace !== -1) {
      text = text.slice(firstBrace);
    }
  }

  // Try direct parse first
  try {
    JSON.parse(text);
    return text;
  } catch {
    // Try removing trailing commas (common LLM mistake)
    const cleaned = text.replace(/,\s*([}\]])/g, '$1');
    return cleaned;
  }
}

export function parseModuleFromLlm(text: string): ParsedSkillOutput {
  // Strategy 1: Delimited format (preferred — avoids JSON-escaping of TypeScript code)
  try {
    const delimited = parseDelimitedResponse(text);
    if (delimited) return delimited;
  } catch {
    // Delimiters found but meta JSON was invalid — fall through to JSON strategies
  }

  // Strategy 2: Direct JSON parse (backward compatibility)
  try {
    return JSON.parse(text);
  } catch {
    // Continue to next strategy
  }

  // Strategy 3: Markdown fences
  const fenceMatch = text.match(/```(?:json)?\s*\n?([\s\S]*?)```/);
  if (fenceMatch) {
    try {
      return JSON.parse(fenceMatch[1].trim());
    } catch {
      // Continue
    }
  }

  // Strategy 4: Brace-matching
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      return JSON.parse(text.slice(firstBrace, lastBrace + 1));
    } catch {
      // Fall through to error
    }
  }

  throw new Error('Failed to parse LLM output as JSON. The model did not produce a valid skill definition.');
}

export function validateParsedOutput(parsed: ParsedSkillOutput): string[] {
  const errors: string[] = [];

  if (!parsed.name || typeof parsed.name !== 'string') {
    errors.push('Missing or invalid "name" field (must be a non-empty string)');
  }
  if (!parsed.description || typeof parsed.description !== 'string') {
    errors.push('Missing or invalid "description" field');
  }
  if (!Array.isArray(parsed.capabilities) || parsed.capabilities.length === 0) {
    errors.push('Must have at least one capability');
  }

  if (!parsed.moduleSource || typeof parsed.moduleSource !== 'string' || parsed.moduleSource.trim().length === 0) {
    errors.push('moduleSource is empty');
  } else if (!parsed.moduleSource.includes('execute')) {
    errors.push('moduleSource must export an "execute" function');
  }

  const m = parsed.manifest;
  if (m) {
    if (Array.isArray(m.oauth)) {
      for (const o of m.oauth) {
        if (!o.providerId) errors.push('OAuth entry missing providerId');
        if (!o.tokenUrl) errors.push('OAuth entry missing tokenUrl');
        if (o.grantType === 'authorization_code' && !o.authorizationUrl) {
          errors.push('OAuth authorization_code entry missing authorizationUrl');
        }
        if (!Array.isArray(o.scopes) || o.scopes.length === 0) {
          errors.push('OAuth entry has empty scopes array');
        }
      }
    }
    if (Array.isArray(m.llmUsage)) {
      for (const l of m.llmUsage) {
        if (!l.purposeId) errors.push('llmUsage entry missing purposeId');
        if (!l.kind) errors.push('llmUsage entry missing kind');
      }
    }
    if (Array.isArray(m.permissions)) {
      for (const p of m.permissions) {
        if (!p.kind) errors.push('Permission entry missing kind');
        if (!p.scope || (typeof p.scope === 'string' && p.scope.trim().length === 0)) {
          errors.push('Permission entry missing scope');
        }
      }
    }
    if (m.sandbox?.networkRules && Array.isArray(m.sandbox.networkRules)) {
      for (const r of m.sandbox.networkRules) {
        if (!r.urlPattern) errors.push('Network rule missing urlPattern');
        if (!Array.isArray(r.methods) || r.methods.length === 0) {
          errors.push('Network rule missing methods');
        }
      }
    }
  }

  return errors;
}

export function validateGeneratedModule(moduleSource: string): void {
  if (!moduleSource || typeof moduleSource !== 'string' || moduleSource.trim().length === 0) {
    throw new Error('Generated skill must have a non-empty moduleSource');
  }

  if (!moduleSource.includes('execute')) {
    throw new Error('Generated module must export an "execute" function');
  }
}

function isOAuthError(error: string): boolean {
  const oauthPatterns = ['OAuth', 'providerId', 'tokenUrl', 'authorizationUrl', 'scopes array'];
  return oauthPatterns.some((p) => error.includes(p));
}

function classifyValidationErrors(errors: string[]): { oauthErrors: string[]; otherErrors: string[] } {
  const oauthErrors: string[] = [];
  const otherErrors: string[] = [];
  for (const e of errors) {
    if (isOAuthError(e)) {
      oauthErrors.push(e);
    } else {
      otherErrors.push(e);
    }
  }
  return { oauthErrors, otherErrors };
}

interface OAuthEnrichResult {
  hasUnresolved: boolean;
  missingOAuthFields: Record<string, string[]>;
  questions: string[];
}

function enrichParsedOAuth(parsed: ParsedSkillOutput): OAuthEnrichResult {
  if (!parsed.manifest || !Array.isArray(parsed.manifest.oauth) || parsed.manifest.oauth.length === 0) {
    return { hasUnresolved: false, missingOAuthFields: {}, questions: [] };
  }

  const allMissing: Record<string, string[]> = {};
  const allQuestions: string[] = [];
  const enrichedOAuth: Partial<SkillOAuthDefinition>[] = [];

  for (let i = 0; i < parsed.manifest.oauth.length; i++) {
    const oauthEntry: Partial<SkillOAuthDefinition> = parsed.manifest.oauth[i] as Partial<SkillOAuthDefinition>;
    const result = enrichOAuthDefinition(oauthEntry, oauthEntry.providerId);
    enrichedOAuth.push(result.definition);

    if (!result.resolved) {
      const key = oauthEntry.providerId || `oauth-${i}`;
      allMissing[key] = result.missingFields;
      allQuestions.push(...buildOAuthQuestions(result.missingFields, key));
    }
  }

  parsed.manifest.oauth = enrichedOAuth as SkillOAuthDefinition[];

  return {
    hasUnresolved: Object.keys(allMissing).length > 0,
    missingOAuthFields: allMissing,
    questions: allQuestions,
  };
}

export function buildManifestFromParsed(parsed: ParsedSkillOutput): SkillManifest {
  const manifest: Partial<SkillManifest> = {
    schemaVersion: '2.0',
    capabilities: parsed.capabilities,
    inputSchema: parsed.inputSchema ?? { type: 'object', properties: {}, required: [] },
    outputSchema: parsed.outputSchema ?? { type: 'object', properties: {}, required: [] },
    requiredBindings: [],
    permissions: [],
    compatibilityRequirements: [],
    oauth: [],
    llmUsage: [],
    wasm: [],
    views: [],
    tools: [],
    lifecycleHooks: [],
    sandbox: {
      isolation: 'standard',
      maxExecutionMs: 30000,
      maxMemoryMB: 64,
      allowedGlobals: [],
      networkRules: [],
    },
    ...(parsed.manifest ?? {}),
  };

  // Infer requiredBindings from OAuth definitions when the LLM didn't generate them
  if (manifest.oauth && manifest.oauth.length > 0 && (!manifest.requiredBindings || manifest.requiredBindings.length === 0)) {
    const inferred: SkillRequiredBinding[] = [];
    const existingScopes = new Set((manifest.requiredBindings ?? []).map((b) => b.scope));

    for (const oauth of manifest.oauth) {
      const clientIdScope = oauth.clientIdBinding || `${oauth.providerId}_client_id`;
      const clientSecretScope = `${oauth.providerId}_client_secret`;

      if (!existingScopes.has(clientIdScope)) {
        inferred.push({
          name: `${oauth.displayName || oauth.providerId} Client ID`,
          scope: clientIdScope,
          description: `OAuth Client ID for ${oauth.displayName || oauth.providerId}`,
          required: true,
        });
        existingScopes.add(clientIdScope);
      }
      if (!existingScopes.has(clientSecretScope)) {
        inferred.push({
          name: `${oauth.displayName || oauth.providerId} Client Secret`,
          scope: clientSecretScope,
          description: `OAuth Client Secret for ${oauth.displayName || oauth.providerId}`,
          required: true,
        });
        existingScopes.add(clientSecretScope);
      }
    }

    manifest.requiredBindings = [...(manifest.requiredBindings ?? []), ...inferred];
  }

  // Ensure every OAuth entry has clientSecretBinding set so the runtime
  // knows which vault binding to resolve for the client_secret parameter.
  for (const oauth of manifest.oauth ?? []) {
    if (!oauth.clientSecretBinding) {
      oauth.clientSecretBinding = `${oauth.providerId}_client_secret`;
    }
  }

  return normalizeManifest(manifest);
}

async function createAndActivateSkill(
  deps: SkillGenerationDeps,
  parsed: ParsedSkillOutput,
): Promise<SkillGenerationResult> {
  validateGeneratedModule(parsed.moduleSource);

  const manifest = buildManifestFromParsed(parsed);

  const draft = await createDraft(
    { packageRepo: deps.packageRepo, idGen: deps.idGen, tsGen: deps.tsGen },
    {
      name: parsed.name,
      description: parsed.description,
      moduleSource: parsed.moduleSource,
      manifest,
      authorship: { origin: 'agent' },
      author: 'agent',
    },
  );

  const pkg = await activateSkill(
    {
      packageRepo: deps.packageRepo,
      skillRegistry: deps.skillRegistry,
      toolRegistry: deps.toolRegistry,
      idGen: deps.idGen,
      tsGen: deps.tsGen,
    },
    draft.id,
  );

  return { status: 'success', skillId: pkg.id, skillName: pkg.name };
}

/**
 * Creates and activates a skill using the new domain model.
 */
export async function createAndActivateSkillV2(
  deps: NewSkillGenerationDeps,
  parsed: ParsedSkillOutput,
): Promise<SkillGenerationResult> {
  validateGeneratedModule(parsed.moduleSource);

  const manifest = buildManifestFromParsed(parsed);

  const { definition, version, instance } = await createSkillDefinition(
    {
      definitionRepo: deps.definitionRepo,
      versionRepo: deps.versionRepo,
      instanceRepo: deps.instanceRepo,
      idGen: deps.idGen,
      tsGen: deps.tsGen,
      transactionRunner: deps.transactionRunner,
    },
    {
      slug: parsed.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, ''),
      displayName: parsed.name,
      description: parsed.description,
      sourceType: 'generated',
      initialVersion: {
        version: '1.0.0',
        manifest,
        moduleSource: parsed.moduleSource,
        createdBy: 'agent',
      },
      createDefaultInstance: true,
    },
  );

  // Publish the version
  const published = await publishSkillVersion(
    {
      definitionRepo: deps.definitionRepo,
      versionRepo: deps.versionRepo,
      toolRegistry: deps.toolRegistry,
      idGen: deps.idGen,
      tsGen: deps.tsGen,
    },
    version!.id,
  );

  // Register in skill registry
  const updatedDef = (await deps.definitionRepo.get(definition.id))!;
  deps.skillRegistry.register(updatedDef, published, instance!);

  return { status: 'success', skillId: definition.id, skillName: definition.slug };
}

export async function generateSkill(
  deps: SkillGenerationDeps,
  description: string,
  constraints: string[],
): Promise<SkillGenerationResult> {
  const toolSummaries = deps.toolRegistry.summaries().map((s) => ({
    name: s.name,
    description: s.description,
  }));
  const skillSummaries = deps.skillRegistry.summaries().map((s) => ({
    name: s.name,
    description: s.description,
  }));

  const systemPrompt = buildGenerationSystemPrompt(toolSummaries, skillSummaries);
  const constraintText = constraints.length > 0
    ? `\nConstraints:\n${constraints.map((c) => `- ${c}`).join('\n')}`
    : '';
  const userMessage = `Generate a skill for:\nDescription: ${description}${constraintText}`;

  const messages: NormalizedMessage[] = [{ role: 'user', content: userMessage }];

  // First attempt — structured output guarantees valid JSON matching schema
  const firstRaw = await deps.llmProvider.generateStructuredResponse(
    systemPrompt,
    messages,
    SKILL_OUTPUT_SCHEMA,
  );

  let parsed: ParsedSkillOutput = normaliseStructuredOutput(firstRaw);
  let oauthEnrich: OAuthEnrichResult = { hasUnresolved: false, missingOAuthFields: {}, questions: [] };

  // Enrich OAuth entries from provider registry before validation
  oauthEnrich = enrichParsedOAuth(parsed);
  let validationErrors = validateParsedOutput(parsed);

  // Smart retry: only retry for non-OAuth errors; OAuth gaps become user clarification
  if (validationErrors.length > 0) {
    const { otherErrors } = classifyValidationErrors(validationErrors);

    // If there are non-OAuth errors, retry the LLM for those
    if (otherErrors.length > 0) {
      const retryMessages: NormalizedMessage[] = [
        { role: 'user', content: userMessage },
        { role: 'assistant', content: JSON.stringify(firstRaw) },
        {
          role: 'user',
          content: `Your previous response had the following errors:\n${validationErrors.map((e) => `- ${e}`).join('\n')}\n\nPlease fix these issues and respond again with a corrected JSON object.`,
        },
      ];

      const retryRaw = await deps.llmProvider.generateStructuredResponse(
        systemPrompt,
        retryMessages,
        SKILL_OUTPUT_SCHEMA,
      );

      parsed = normaliseStructuredOutput(retryRaw);

      // Enrich OAuth after retry too
      oauthEnrich = enrichParsedOAuth(parsed);

      const retryErrors = validateParsedOutput(parsed);
      if (retryErrors.length > 0) {
        const { otherErrors: retryOtherErrors } = classifyValidationErrors(retryErrors);

        if (retryOtherErrors.length === 0 && oauthEnrich.hasUnresolved) {
          return {
            status: 'needs_user_input',
            missingOAuthFields: oauthEnrich.missingOAuthFields,
            questions: oauthEnrich.questions,
            partialContext: parsed,
          };
        }

        throw new Error(`Skill generation failed after retry. Errors: ${retryErrors.join('; ')}`);
      }
    } else if (oauthEnrich.hasUnresolved) {
      return {
        status: 'needs_user_input',
        missingOAuthFields: oauthEnrich.missingOAuthFields,
        questions: oauthEnrich.questions,
        partialContext: parsed,
      };
    } else {
      throw new Error(`Skill generation failed. Errors: ${validationErrors.join('; ')}`);
    }
  } else if (oauthEnrich.hasUnresolved) {
    return {
      status: 'needs_user_input',
      missingOAuthFields: oauthEnrich.missingOAuthFields,
      questions: oauthEnrich.questions,
      partialContext: parsed,
    };
  }

  return createAndActivateSkill(deps, parsed);
}

export async function generateSkillWithContext(
  deps: SkillGenerationDeps,
  partialContext: ParsedSkillOutput,
  userProvidedOAuth: Record<string, Partial<SkillOAuthDefinition>>,
): Promise<SkillGenerationResult> {
  // Merge user-provided OAuth data into partial context
  if (partialContext.manifest && Array.isArray(partialContext.manifest.oauth)) {
    for (let i = 0; i < partialContext.manifest.oauth.length; i++) {
      const entry = partialContext.manifest.oauth[i] as Partial<SkillOAuthDefinition>;
      const providerId = entry.providerId;
      const userData = providerId ? userProvidedOAuth[providerId] : undefined;

      if (userData) {
        // Merge: user data fills in missing fields
        const merged = { ...entry };
        for (const [key, value] of Object.entries(userData)) {
          if (value !== undefined && value !== null && value !== '') {
            (merged as Record<string, unknown>)[key] = value;
          }
        }
        partialContext.manifest.oauth[i] = merged as SkillOAuthDefinition;
      }
    }
  }

  // Re-enrich after merge (in case user provided partial data that hints at a known provider)
  const enrichResult = enrichParsedOAuth(partialContext);
  if (enrichResult.hasUnresolved) {
    return {
      status: 'needs_user_input',
      missingOAuthFields: enrichResult.missingOAuthFields,
      questions: enrichResult.questions,
      partialContext,
    };
  }

  const validationErrors = validateParsedOutput(partialContext);
  if (validationErrors.length > 0) {
    return { status: 'error', error: `Validation failed: ${validationErrors.join('; ')}` };
  }

  return createAndActivateSkill(deps, partialContext);
}
