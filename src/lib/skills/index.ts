/** @deprecated Use validateSkillVersion for the new domain model */
export { validateSkillDraft } from './skill-validation-service';
export { validateSkillVersion } from './skill-validation-service';
export type { SkillValidationDeps } from './skill-validation-service';

/** @deprecated Use createSkillDefinition + createSkillVersion instead */
export { createDraft, updateDraft, versionDraft, markAuthorship, deleteDraft } from './skill-authoring-service';
export type { SkillAuthoringDeps, CreateDraftInput, UpdateDraftInput } from './skill-authoring-service';
export type { NewSkillAuthoringDeps } from './skill-authoring-service';

export { createSkillRegistry } from './skill-registry';
export type { SkillRegistry, SkillRegistration } from './skill-registry';

/** @deprecated Use activateSkillV2, disableSkillInstance, enableSkillInstance instead */
export { activateSkill, disableSkill, enableSkill } from './skill-lifecycle-service';
export { activateSkillV2, disableSkillInstance, enableSkillInstance } from './skill-lifecycle-service';
export type { SkillLifecycleDeps, NewSkillLifecycleDeps } from './skill-lifecycle-service';

export { createSkillDefinition, listSkillDefinitions, archiveSkillDefinition } from './skill-definition-service';
export type { SkillDefinitionServiceDeps, CreateSkillDefinitionInput, ListSkillDefinitionsFilter } from './skill-definition-service';

export { createSkillVersion, publishSkillVersion, deprecateSkillVersion } from './skill-version-service';
export type { SkillVersionServiceDeps, CreateSkillVersionInput } from './skill-version-service';

export { exportSkill, importSkill, serializeExportPackage, deserializeExportPackage } from './skill-import-export-service';
export type { SkillImportExportDeps } from './skill-import-export-service';

export { checkSkillCompatibility } from './skill-compatibility-service';
export type { SkillCompatibilityDeps } from './skill-compatibility-service';

export { generateSkill, generateSkillWithContext, parseModuleFromLlm, validateGeneratedModule, buildGenerationSystemPrompt } from './skill-generation-service';
export type { SkillGenerationDeps, SkillGenerationResult, SkillGenerationStatus, ParsedSkillOutput } from './skill-generation-service';

export { resolveOAuthProvider, enrichOAuthDefinition, buildOAuthQuestions } from './oauth-provider-resolution-service';
export type { WellKnownOAuthProvider, OAuthEnrichmentResult } from './oauth-provider-resolution-service';

export { updateSkillWithLlm } from './skill-update-service';
export type { SkillUpdateDeps, SkillUpdateResult } from './skill-update-service';

export { executeSkillModule } from './skill-module-executor';
export type { SkillModuleExecutorDeps, SkillModulePackage } from './skill-module-executor';

export { routeSkillExecution } from './execution-mode-router';
export type { ExecutionModeRouterDeps } from './execution-mode-router';

export { executeFlowSkill } from './flow-execution-engine';
export { executeAgenticSkill } from './agentic-execution-engine';

export { SkillPausedSignal, SkillWaitingInputSignal, SkillBudgetExceededSignal, isSkillSignal } from './execution-signals';

export {
  createInMemorySkillStorage,
  createInMemoryOAuthTokenStore,
  createPendingOAuthFlowInitiator,
  createBrowserOAuthFlowInitiator,
  createInMemoryWasmCache,
} from './runtime-adapters';
export type { SkillStorageFns, BrowserOAuthFlowDeps } from './runtime-adapters';
