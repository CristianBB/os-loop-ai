import type {
  LlmProvider,
  SkillManifest,
  UUIDv7,
  IsoDateString,
} from '@/types';
import type { SkillPackageRepository, SkillDefinitionRepository, SkillVersionRepository, SkillInstanceRepository, SecretBindingRepository } from '@/lib/db/repositories/interfaces';
import type { SkillRegistry } from './skill-registry';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import { createDraft } from './skill-authoring-service';
import { activateSkill, disableSkill } from './skill-lifecycle-service';
import { validateGeneratedModule, buildGenerationSystemPrompt, normaliseStructuredOutput } from './skill-generation-service';
import { SKILL_OUTPUT_SCHEMA } from './skill-output-schema';
import type { ParsedSkillOutput } from './skill-generation-service';
import { createSkillVersion, publishSkillVersion } from './skill-version-service';

export interface SkillUpdateDeps {
  llmProvider: LlmProvider;
  packageRepo: SkillPackageRepository;
  skillRegistry: SkillRegistry;
  toolRegistry: ToolRegistry;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export interface NewSkillUpdateDeps {
  llmProvider: LlmProvider;
  definitionRepo: SkillDefinitionRepository;
  versionRepo: SkillVersionRepository;
  instanceRepo: SkillInstanceRepository;
  secretBindingRepo: SecretBindingRepository;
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

  const userMessage = `Update this existing skill definition:\n\n${currentDefinition}\n\nApply these changes:\n${changesText}\n\nReturn the complete updated skill definition as a JSON object.`;

  const rawResult = await deps.llmProvider.generateStructuredResponse(
    systemPrompt,
    [{ role: 'user', content: userMessage }],
    SKILL_OUTPUT_SCHEMA,
  );

  const result = normaliseStructuredOutput(rawResult);

  if (!result.name || typeof result.name !== 'string') {
    throw new Error('Updated skill definition missing required field "name"');
  }
  if (!result.description || typeof result.description !== 'string') {
    throw new Error('Updated skill definition missing required field "description"');
  }
  if (!Array.isArray(result.capabilities) || result.capabilities.length === 0) {
    throw new Error('Updated skill definition must have at least one capability');
  }

  validateGeneratedModule(result.moduleSource);

  // Bump minor version
  const versionParts = existing.version.split('.').map(Number);
  const newVersion = `${versionParts[0]}.${versionParts[1] + 1}.${versionParts[2]}`;

  const draft = await createDraft(
    { packageRepo: deps.packageRepo, idGen: deps.idGen, tsGen: deps.tsGen },
    {
      name: result.name,
      description: result.description,
      moduleSource: result.moduleSource,
      manifest: {
        schemaVersion: '2.0',
        capabilities: result.capabilities,
        inputSchema: result.inputSchema ?? { type: 'object', properties: {}, required: [] },
        outputSchema: result.outputSchema ?? { type: 'object', properties: {}, required: [] },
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
  const draftWithVersion = await deps.packageRepo.get(draft.id);
  if (draftWithVersion) {
    await deps.packageRepo.put({ ...draftWithVersion, version: newVersion });
  }

  const lifecycleDeps = {
    packageRepo: deps.packageRepo,
    skillRegistry: deps.skillRegistry,
    toolRegistry: deps.toolRegistry,
    idGen: deps.idGen,
    tsGen: deps.tsGen,
  };

  const newPkg = await activateSkill(lifecycleDeps, draft.id);

  // Disable the old package
  try {
    await disableSkill(lifecycleDeps, existing.id);
  } catch {
    // Old package may already be unregistered if names collided
  }

  return { skillId: newPkg.id, newVersion: newPkg.version };
}

/**
 * Updates a skill by creating a new version under the same definition.
 */
export async function updateSkillWithLlmV2(
  deps: NewSkillUpdateDeps,
  definitionId: string,
  changes: Record<string, unknown>,
): Promise<SkillUpdateResult> {
  const definition = await deps.definitionRepo.get(definitionId);
  if (!definition) {
    throw new Error(`Skill definition not found: ${definitionId}`);
  }

  const latestVersion = definition.latestVersionId
    ? await deps.versionRepo.get(definition.latestVersionId)
    : undefined;

  if (!latestVersion) {
    throw new Error(`No version found for definition: ${definitionId}`);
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
      name: definition.slug,
      description: definition.description,
      capabilities: latestVersion.manifest.capabilities,
      inputSchema: latestVersion.manifest.inputSchema,
      outputSchema: latestVersion.manifest.outputSchema,
      moduleSource: latestVersion.moduleSource,
    },
    null,
    2,
  );

  const changesText = JSON.stringify(changes, null, 2);
  const userMessage = `Update this existing skill definition:\n\n${currentDefinition}\n\nApply these changes:\n${changesText}\n\nReturn the complete updated skill definition as a JSON object.`;

  const v2Raw = await deps.llmProvider.generateStructuredResponse(
    systemPrompt,
    [{ role: 'user', content: userMessage }],
    SKILL_OUTPUT_SCHEMA,
  );

  const v2Result = normaliseStructuredOutput(v2Raw);

  if (!v2Result.name || typeof v2Result.name !== 'string') {
    throw new Error('Updated skill definition missing required field "name"');
  }
  if (!v2Result.description || typeof v2Result.description !== 'string') {
    throw new Error('Updated skill definition missing required field "description"');
  }
  if (!Array.isArray(v2Result.capabilities) || v2Result.capabilities.length === 0) {
    throw new Error('Updated skill definition must have at least one capability');
  }

  validateGeneratedModule(v2Result.moduleSource);

  // Bump minor version
  const versionParts = latestVersion.version.split('.').map(Number);
  const newVersionStr = `${versionParts[0]}.${versionParts[1] + 1}.${versionParts[2]}`;

  // Create new version under same definition
  const newVersion = await createSkillVersion(
    {
      definitionRepo: deps.definitionRepo,
      versionRepo: deps.versionRepo,
      toolRegistry: deps.toolRegistry,
      idGen: deps.idGen,
      tsGen: deps.tsGen,
    },
    {
      skillDefinitionId: definition.id,
      version: newVersionStr,
      manifest: {
        schemaVersion: '2.0',
        capabilities: v2Result.capabilities,
        inputSchema: v2Result.inputSchema ?? { type: 'object', properties: {}, required: [] },
        outputSchema: v2Result.outputSchema ?? { type: 'object', properties: {}, required: [] },
        requiredBindings: latestVersion.manifest.requiredBindings,
        permissions: latestVersion.manifest.permissions,
        compatibilityRequirements: latestVersion.manifest.compatibilityRequirements,
        oauth: latestVersion.manifest.oauth,
        llmUsage: latestVersion.manifest.llmUsage,
        wasm: latestVersion.manifest.wasm,
        views: latestVersion.manifest.views,
        tools: latestVersion.manifest.tools,
        lifecycleHooks: latestVersion.manifest.lifecycleHooks,
        sandbox: latestVersion.manifest.sandbox,
      } as SkillManifest,
      moduleSource: v2Result.moduleSource,
      createdBy: 'agent',
    },
  );

  // Publish the new version
  await publishSkillVersion(
    {
      definitionRepo: deps.definitionRepo,
      versionRepo: deps.versionRepo,
      toolRegistry: deps.toolRegistry,
      idGen: deps.idGen,
      tsGen: deps.tsGen,
    },
    newVersion.id,
  );

  return { skillId: definition.id, newVersion: newVersionStr };
}
