import { z } from 'zod';
import type { StructuredOutputSchema } from '@/types';

/**
 * Shape of each parameter definition the LLM returns inside
 * inputSchema / outputSchema arrays in structured output mode.
 *
 * Structured output requires additionalProperties: false on every object,
 * so dynamic-key maps (JSON Schema "properties") cannot be used directly.
 * Instead we ask for an array of these definitions and convert to a proper
 * JSON Schema object after receiving the response.
 */
export interface SchemaParamDefinition {
  name: string;
  type: string;
  description: string;
  required: boolean;
}

/**
 * Converts an array of parameter definitions (structured-output-safe)
 * into a standard JSON Schema object used by the rest of the system.
 */
export function paramArrayToJsonSchema(
  params: SchemaParamDefinition[],
): Record<string, unknown> {
  const properties: Record<string, Record<string, string>> = {};
  const required: string[] = [];
  for (const p of params) {
    const prop: Record<string, string> = { type: p.type };
    if (p.description) {
      prop.description = p.description;
    }
    properties[p.name] = prop;
    if (p.required) {
      required.push(p.name);
    }
  }
  return { type: 'object', properties, required };
}

// ── Reusable Zod sub-schemas ──────────────────────────────────────────

const ParamItemSchema = z.object({
  name: z.string().describe('Parameter name'),
  type: z.string().describe('JSON Schema type (string, number, boolean, array, object)'),
  description: z.string().describe('What this parameter is for'),
  required: z.boolean().describe('Whether this parameter is required'),
});

const NetworkRuleSchema = z.object({
  urlPattern: z.string().describe('URL pattern to allow (e.g. https://api.example.com/*)'),
  methods: z.array(z.string()).describe('HTTP methods allowed'),
  description: z.string().describe('What this network rule allows'),
});

const OAuthItemSchema = z.object({
  providerId: z.string().describe('OAuth provider identifier (e.g. google, github)'),
  displayName: z.string().describe('Human-readable provider name'),
  grantType: z.string().describe('OAuth grant type (authorization_code)'),
  authorizationUrl: z.string().describe('OAuth authorization endpoint URL'),
  tokenUrl: z.string().describe('OAuth token endpoint URL'),
  scopes: z.array(z.string()).describe('OAuth scopes to request'),
  pkceRequired: z.boolean().describe('Whether PKCE is required'),
  clientIdBinding: z.string().describe('Vault binding name for the client ID'),
  clientSecretBinding: z.string().describe('Vault binding name for the client secret'),
  redirectPath: z.string().describe('OAuth redirect path'),
});

const LlmUsageItemSchema = z.object({
  purposeId: z.string().describe('Unique purpose identifier for this LLM usage'),
  kind: z.string().describe('Kind of LLM usage: classification, generation, extraction, summarization, custom'),
  description: z.string().describe('What this LLM call does'),
  estimatedTokenBudget: z.number().describe('Estimated max tokens for this call'),
  modelPreference: z.string().describe('Preferred model or empty string for default'),
  temperatureHint: z.number().describe('Suggested temperature for this call'),
});

const WasmItemSchema = z.object({
  moduleId: z.string().describe('WASM module identifier'),
  description: z.string().describe('What this WASM module does'),
});

const PermissionItemSchema = z.object({
  kind: z.string().describe('Permission kind: network, storage, vault, conversation, llm, browser, wasm'),
  scope: z.string().describe('Permission scope identifier'),
  description: z.string().describe('What this permission allows'),
});

const RequiredBindingItemSchema = z.object({
  name: z.string().describe('Human-readable binding name'),
  scope: z.string().describe('Binding scope key used in host.vault.resolveBinding()'),
  description: z.string().describe('What this binding is for'),
  required: z.boolean().describe('Whether this binding is required'),
});

const SandboxSchema = z.object({
  isolation: z.string().describe('Sandbox isolation level (standard)'),
  maxExecutionMs: z.number().describe('Maximum execution time in milliseconds'),
  maxMemoryMB: z.number().describe('Maximum memory in megabytes'),
  allowedGlobals: z.array(z.string()).describe('Allowed browser globals'),
  networkRules: z.array(NetworkRuleSchema).describe('Network access rules'),
});

export const ManifestSchema = z.object({
  oauth: z.array(OAuthItemSchema).describe('OAuth provider definitions'),
  llmUsage: z.array(LlmUsageItemSchema).describe('LLM usage declarations'),
  wasm: z.array(WasmItemSchema).describe('WASM module declarations'),
  permissions: z.array(PermissionItemSchema).describe('Permission declarations'),
  requiredBindings: z.array(RequiredBindingItemSchema).describe('Required vault bindings'),
  sandbox: SandboxSchema,
}).describe('Skill manifest with oauth, llmUsage, permissions, sandbox, etc.');

// ── Main Zod schema ─────────────────────────────────────────────────

export const SkillOutputZodSchema = z.object({
  name: z.string().describe('kebab-case skill name'),
  description: z.string().describe('What the skill does'),
  capabilities: z.array(z.string()).describe('Capability tags for the skill'),
  inputSchema: z.array(ParamItemSchema).describe('Input parameters the skill accepts (array of {name, type, description, required})'),
  outputSchema: z.array(ParamItemSchema).describe('Output parameters the skill returns (array of {name, type, description, required})'),
  moduleSource: z.string().describe('Raw TypeScript source code for the skill module. Must export an execute function.'),
  manifestJson: z.string().describe('JSON string of the manifest object with oauth, llmUsage, wasm, permissions, requiredBindings, and sandbox fields'),
});

export type SkillOutput = z.infer<typeof SkillOutputZodSchema>;

// ── Structured output schema for provider calls ─────────────────────

export const SKILL_OUTPUT_SCHEMA: StructuredOutputSchema = {
  name: 'skill_output',
  description: 'A complete skill definition with metadata and TypeScript source code',
  zodSchema: SkillOutputZodSchema,
};
