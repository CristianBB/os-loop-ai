import type {
  LlmProvider,
  SkillManifest,
  UUIDv7,
  IsoDateString,
} from '@/types';
import type { SkillDraftRepository, SkillPackageRepository } from '@/lib/db/repositories/interfaces';
import type { SkillRegistry } from './skill-registry';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import { createDraft } from './skill-authoring-service';
import { activateSkill } from './skill-lifecycle-service';

export interface SkillGenerationDeps {
  llmProvider: LlmProvider;
  draftRepo: SkillDraftRepository;
  packageRepo: SkillPackageRepository;
  skillRegistry: SkillRegistry;
  toolRegistry: ToolRegistry;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export interface SkillGenerationResult {
  skillId: UUIDv7;
  skillName: string;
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
Respond with ONLY a JSON object (no markdown fences, no explanation):
{
  "name": "kebab-case-skill-name",
  "description": "Brief description of what the skill does",
  "capabilities": ["capability-tag-1"],
  "inputSchema": { "type": "object", "properties": { ... }, "required": [...] },
  "outputSchema": { "type": "object", "properties": { ... }, "required": [...] },
  "moduleSource": "export async function execute(args, host) { ... }",
  "manifest": {
    "oauth": [],
    "llmUsage": [],
    "wasm": [],
    "permissions": [],
    "sandbox": {
      "isolation": "standard",
      "maxExecutionMs": 30000,
      "maxMemoryMB": 64,
      "allowedGlobals": [],
      "networkRules": []
    }
  }
}`;
}

export function parseModuleFromLlm(text: string): {
  name: string;
  description: string;
  capabilities: string[];
  inputSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown>;
  moduleSource: string;
  manifest: Partial<SkillManifest>;
} {
  // Try direct parse
  try {
    return JSON.parse(text);
  } catch {
    // Continue to next strategy
  }

  // Try extracting from markdown fences
  const fenceMatch = text.match(/```(?:json)?\s*\n?([\s\S]*?)```/);
  if (fenceMatch) {
    try {
      return JSON.parse(fenceMatch[1].trim());
    } catch {
      // Continue
    }
  }

  // Try brace-matching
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

export function validateGeneratedModule(moduleSource: string): void {
  if (!moduleSource || typeof moduleSource !== 'string' || moduleSource.trim().length === 0) {
    throw new Error('Generated skill must have a non-empty moduleSource');
  }

  if (!moduleSource.includes('execute')) {
    throw new Error('Generated module must export an "execute" function');
  }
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

  const response = await deps.llmProvider.generateResponse(
    systemPrompt,
    [{ role: 'user', content: userMessage }],
    [],
  );

  if (!response.textContent) {
    throw new Error('LLM returned empty response when generating skill');
  }

  const parsed = parseModuleFromLlm(response.textContent);

  if (!parsed.name || typeof parsed.name !== 'string') {
    throw new Error('Generated skill definition missing required field "name"');
  }
  if (!parsed.description || typeof parsed.description !== 'string') {
    throw new Error('Generated skill definition missing required field "description"');
  }
  if (!Array.isArray(parsed.capabilities) || parsed.capabilities.length === 0) {
    throw new Error('Generated skill definition must have at least one capability');
  }

  validateGeneratedModule(parsed.moduleSource);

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

  const draft = await createDraft(
    { draftRepo: deps.draftRepo, idGen: deps.idGen, tsGen: deps.tsGen },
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
      draftRepo: deps.draftRepo,
      packageRepo: deps.packageRepo,
      skillRegistry: deps.skillRegistry,
      toolRegistry: deps.toolRegistry,
      idGen: deps.idGen,
      tsGen: deps.tsGen,
    },
    draft.id,
  );

  return { skillId: pkg.id, skillName: pkg.name };
}
