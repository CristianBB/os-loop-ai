import type {
  LlmProvider,
  UUIDv7,
  IsoDateString,
} from '@/types';
import type { SkillDraftRepository, SkillPackageRepository } from '@/lib/db/repositories/interfaces';
import type { SkillRegistry } from './skill-registry';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import { createDraft } from './skill-authoring-service';
import { activateSkill, disableSkill } from './skill-lifecycle-service';
import { parseModuleFromLlm, validateGeneratedModule, buildGenerationSystemPrompt } from './skill-generation-service';

export interface SkillUpdateDeps {
  llmProvider: LlmProvider;
  packageRepo: SkillPackageRepository;
  draftRepo: SkillDraftRepository;
  skillRegistry: SkillRegistry;
  toolRegistry: ToolRegistry;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export interface SkillUpdateResult {
  skillId: string;
  newVersion: string;
}

export async function updateSkillWithLlm(
  deps: SkillUpdateDeps,
  skillId: string,
  changes: Record<string, unknown>,
): Promise<SkillUpdateResult> {
  const existing = await deps.packageRepo.get(skillId);
  if (!existing) {
    throw new Error(`Skill package not found: ${skillId}`);
  }

  const toolSummaries = deps.toolRegistry.summaries().map((s) => ({
    name: s.name,
    description: s.description,
  }));
  const skillSummaries = deps.skillRegistry.summaries().map((s) => ({
    name: s.name,
    description: s.description,
  }));

  const systemPrompt = buildGenerationSystemPrompt(toolSummaries, skillSummaries);

  const currentDefinition = JSON.stringify(
    {
      name: existing.name,
      description: existing.description,
      capabilities: existing.manifest.capabilities,
      inputSchema: existing.manifest.inputSchema,
      outputSchema: existing.manifest.outputSchema,
      moduleSource: existing.moduleSource,
    },
    null,
    2,
  );

  const changesText = JSON.stringify(changes, null, 2);

  const userMessage = `Update this existing skill definition:\n\n${currentDefinition}\n\nApply these changes:\n${changesText}\n\nReturn the complete updated skill definition as JSON.`;

  const response = await deps.llmProvider.generateResponse(
    systemPrompt,
    [{ role: 'user', content: userMessage }],
    [],
  );

  if (!response.textContent) {
    throw new Error('LLM returned empty response when updating skill');
  }

  const parsed = parseModuleFromLlm(response.textContent);

  if (!parsed.name || typeof parsed.name !== 'string') {
    throw new Error('Updated skill definition missing required field "name"');
  }
  if (!parsed.description || typeof parsed.description !== 'string') {
    throw new Error('Updated skill definition missing required field "description"');
  }
  if (!Array.isArray(parsed.capabilities) || parsed.capabilities.length === 0) {
    throw new Error('Updated skill definition must have at least one capability');
  }

  validateGeneratedModule(parsed.moduleSource);

  // Bump minor version
  const versionParts = existing.version.split('.').map(Number);
  const newVersion = `${versionParts[0]}.${versionParts[1] + 1}.${versionParts[2]}`;

  const draft = await createDraft(
    { draftRepo: deps.draftRepo, idGen: deps.idGen, tsGen: deps.tsGen },
    {
      name: parsed.name,
      description: parsed.description,
      moduleSource: parsed.moduleSource,
      manifest: {
        schemaVersion: '2.0',
        capabilities: parsed.capabilities,
        inputSchema: parsed.inputSchema ?? { type: 'object', properties: {}, required: [] },
        outputSchema: parsed.outputSchema ?? { type: 'object', properties: {}, required: [] },
        requiredBindings: existing.manifest.requiredBindings,
        permissions: existing.manifest.permissions,
        compatibilityRequirements: existing.manifest.compatibilityRequirements,
        oauth: existing.manifest.oauth,
        llmUsage: existing.manifest.llmUsage,
        wasm: existing.manifest.wasm,
        views: existing.manifest.views,
        tools: existing.manifest.tools,
        lifecycleHooks: existing.manifest.lifecycleHooks,
        sandbox: existing.manifest.sandbox,
      },
      authorship: { origin: 'agent' },
      author: existing.author,
    },
  );

  // Version the draft with the bumped version
  const draftWithVersion = await deps.draftRepo.get(draft.id);
  if (draftWithVersion) {
    await deps.draftRepo.put({ ...draftWithVersion, version: newVersion });
  }

  const newPkg = await activateSkill(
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

  // Disable the old package
  try {
    await disableSkill(
      {
        draftRepo: deps.draftRepo,
        packageRepo: deps.packageRepo,
        skillRegistry: deps.skillRegistry,
        toolRegistry: deps.toolRegistry,
        idGen: deps.idGen,
        tsGen: deps.tsGen,
      },
      existing.id,
    );
  } catch {
    // Old package may already be unregistered if names collided
  }

  return { skillId: newPkg.id, newVersion: newPkg.version };
}
