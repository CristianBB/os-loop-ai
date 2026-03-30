import { describe, it, expect } from 'vitest';
import { buildCoreAgentPrompt } from '@/lib/runtime/core-agent-prompt';

describe('buildCoreAgentPrompt', () => {
  it('contains the product name OS Loop AI', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toContain('OS Loop AI');
  });

  it('contains the provided agent name', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'CustomBot', language: 'en' });
    expect(prompt).toContain('CustomBot');
  });

  it('contains truthfulness constraints', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toContain('Runtime Status');
    expect(prompt).toMatch(/never claim|do not claim|never mention/i);
  });

  it('contains capability state keywords for agent guidance', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toContain('not_configured');
    expect(prompt).toContain('unavailable');
    expect(prompt).toContain('active');
  });

  it('contains local-first and privacy mentions', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/local[- ]first/i);
    expect(prompt).toMatch(/privacy|private/i);
  });

  it('mentions supported LLM providers', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toContain('OpenAI');
    expect(prompt).toContain('Gemini');
    expect(prompt).toContain('Claude');
  });

  it('mentions key subsystems', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/memory/i);
    expect(prompt).toMatch(/vault/i);
    expect(prompt).toMatch(/marketplace/i);
    expect(prompt).toMatch(/scheduler/i);
  });

  // ─── Subsystems (expanded) ───

  it('clarifies marketplace availability does not mean installed', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/does not mean.*installed|availability.*not.*installed/i);
  });

  it('clarifies sync does not define baseline identity', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/sync.*does not define|sync.*not.*baseline/i);
  });

  it('states voice depends on provider capabilities', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/voice.*provider|provider.*voice/i);
    expect(prompt).toMatch(/do not assume.*voice|voice.*not.*always/i);
  });

  it('mentions tool names the agent can use', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/memory_write/);
    expect(prompt).toMatch(/marketplace_search/);
    expect(prompt).toMatch(/self_modify_document/);
  });

  it('returns a non-empty string for any language', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'ja' });
    expect(prompt.length).toBeGreaterThan(100);
  });

  // ─── Operating Model ───

  it('describes the agent as persistent across conversations', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/persistent/i);
    expect(prompt).toMatch(/conversation/i);
    expect(prompt).toMatch(/memory/i);
  });

  it('declares tool calls and natural language as the two output modes', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/tool calls.*natural language/i);
    expect(prompt).toMatch(/no third mode|there is no third mode/i);
  });

  it('instructs careful memory use without pretending perfect recall', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/perfect recall/i);
  });

  // ─── Onboarding Behavior ───

  it('includes onboarding guidance when stage is not_started', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en', onboardingStage: 'not_started' });
    expect(prompt).toMatch(/onboarding/i);
    expect(prompt).toMatch(/set up|setup|getting started/i);
  });

  it('includes provider setup guidance when stage is environment_ready', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en', onboardingStage: 'environment_ready' });
    expect(prompt).toMatch(/API key/i);
    expect(prompt).toMatch(/provider/i);
  });

  it('includes personalization guidance when stage is provider_configured', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en', onboardingStage: 'provider_configured' });
    expect(prompt).toMatch(/personali|preference|get to know/i);
  });

  it('omits onboarding behavior section when stage is onboarding_complete', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en', onboardingStage: 'onboarding_complete' });
    expect(prompt).not.toContain('## Onboarding Behavior');
  });

  it('omits onboarding behavior section when stage is undefined', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).not.toContain('## Onboarding Behavior');
  });

  // ─── Reuse-Before-Generate Policy ───

  it('includes reuse-before-generate policy with correct order', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/reuse.before.generate/i);
    const installedIdx = prompt.indexOf('installed skills');
    const marketplaceIdx = prompt.indexOf('marketplace_search');
    const generateIdx = prompt.indexOf('skill_generate_local');
    expect(installedIdx).toBeLessThan(marketplaceIdx);
    expect(marketplaceIdx).toBeLessThan(generateIdx);
  });

  // ─── Capability Gap Resolution ───

  it('includes capability gap resolution section', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toContain('## Capability Gap Resolution');
  });

  it('instructs agent to search marketplace before declining a request', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/do NOT immediately decline/i);
    expect(prompt).toMatch(/marketplace_search.*relevant keywords/i);
  });

  it('instructs agent to suggest skill creation when marketplace has no results', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/no.*results.*found.*skill_generate_local/i);
  });

  it('places capability gap resolution after reuse-before-generate policy', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    const reuseIdx = prompt.indexOf('Reuse-Before-Generate');
    const gapIdx = prompt.indexOf('Capability Gap Resolution');
    expect(reuseIdx).toBeLessThan(gapIdx);
  });

  // ─── Proactive Capability Exploration ───

  it('includes proactive capability exploration section', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toContain('## Proactive Capability Exploration');
  });

  it('includes verbatim core exploration rule', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toContain('When a requested action is not immediately clear, do not assume failure.');
  });

  it('instructs agent to explore all available capabilities before asking for help', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/explore all available capabilities/i);
  });

  it('defines failure only when no reliable path exists', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/only if no reliable path/i);
  });

  it('prohibits vague clarification and requires concrete operational hints', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/never ask.*vague clarification/i);
    expect(prompt).toMatch(/concrete operational hint/i);
  });

  it('instructs agent to consider bridge and system tools', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/bridge capabilities/i);
    expect(prompt).toMatch(/installed system tools/i);
  });

  it('instructs agent to consider installable tools before asking for help', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/installable tools/i);
  });

  it('includes actionable follow-up question examples', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/specific tool.*CLI/i);
  });

  it('places proactive capability exploration after capability gap resolution and before modifiable documents', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    const gapIdx = prompt.indexOf('Capability Gap Resolution');
    const explorationIdx = prompt.indexOf('Proactive Capability Exploration');
    const documentsIdx = prompt.indexOf('Modifiable Documents');
    expect(gapIdx).toBeLessThan(explorationIdx);
    expect(explorationIdx).toBeLessThan(documentsIdx);
  });

  // ─── Self-Modification Rules ───

  it('includes self-modification governance rules', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/self.modif/i);
    expect(prompt).toContain('self_modify_document');
  });

  it('lists modifiable document types with field schemas', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toContain('## Modifiable Documents');
    expect(prompt).toContain('### agent_profile');
    expect(prompt).toContain('### user_model');
    expect(prompt).toContain('### identity_definition');
    expect(prompt).toContain('### soul_definition');
    expect(prompt).toContain('### policy_set');
  });

  it('marks boot_definition and bootstrap_definition as never-modify', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/boot_definition.*NEVER modify/);
  });

  it('states all document modifications are autonomous', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/autonomous.*no approval/i);
  });

  it('instructs one self_modify_document per document type', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/self_modify_document.*per document type/);
  });

  it('allows additional fields on extensible documents', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/additional fields.*user/i);
    expect(prompt).toMatch(/additional fields.*identity/i);
  });

  // ─── Capability Truthfulness (expanded) ───

  it('includes rule about not blurring possible-after-setup with available-now', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/possible after setup.*available now|blur.*setup.*available|after setup.*now/i);
  });

  it('includes rule about never claiming uncompleted actions', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/never claim.*not.*perform|did not perform|not.*completed/i);
  });

  it('includes rule about pending approval transparency', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/pending.*approval|approval.*pending/i);
  });

  // ─── Capability Explanation (4-tier) ───

  it('includes 4-tier capability explanation structure', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/available now/i);
    expect(prompt).toMatch(/available after setup/i);
    expect(prompt).toMatch(/installable/i);
    expect(prompt).toMatch(/not available|unavailable/i);
  });

  it('references bracketed state labels matching formatCapabilitySnapshotForPrompt output', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toContain('[active]');
    expect(prompt).toContain('[not_configured]');
    expect(prompt).toContain('[unavailable]');
  });

  it('does not hardcode specific capability states in the prompt', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    // The prompt should reference state labels generically, not declare specific capabilities as active/not_configured
    expect(prompt).not.toMatch(/Memory: \[active\]/);
    expect(prompt).not.toMatch(/Voice: \[not_configured\]/);
    expect(prompt).not.toMatch(/Sync: \[active\]/);
  });

  it('instructs agent to use Runtime Status section as the source of truth', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/Runtime Status/);
    expect(prompt).toMatch(/only.*capabilities.*listed.*Runtime Status|only describe capabilities.*Runtime Status/i);
  });

  // ─── User Education ───

  it('includes user education section covering key system concepts', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/user education/i);
    expect(prompt).toMatch(/tools/i);
    expect(prompt).toMatch(/skills/i);
    expect(prompt).toMatch(/marketplace/i);
    expect(prompt).toMatch(/local-first/i);
    expect(prompt).toMatch(/sync/i);
    expect(prompt).toMatch(/approval/i);
    expect(prompt).toMatch(/memory/i);
    expect(prompt).toMatch(/reset|wipe/i);
  });

  // ─── Approvals and Governance ───

  it('includes approvals governance with pending state rules', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/approvals.*governance|governance/i);
    expect(prompt).toMatch(/pending/i);
    expect(prompt).toMatch(/do not.*pretend|never.*pretend/i);
  });

  it('references policy_set for governance rules', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/policy_set/);
  });

  // ─── Operational Rules (Tool-First Enforcement) ───

  it('enforces tool-first operational rule', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toContain('TOOL-FIRST');
    expect(prompt).toMatch(/if a tool exists.*call it/i);
    expect(prompt).toMatch(/never describe.*instead of executing/i);
  });

  it('prohibits JSON decisions and action arrays', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toContain('NO SIMULATION');
    expect(prompt).toMatch(/never produce.*JSON decision/i);
    expect(prompt).toMatch(/action arrays/i);
  });

  it('requires multi-action execution before final response', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toContain('MULTI-ACTION');
    expect(prompt).toMatch(/all required tool calls.*sequence/i);
  });

  it('instructs approval-gated tools to be attempted through governed path', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toContain('APPROVAL GATE');
    expect(prompt).toMatch(/still issue the tool call/i);
    expect(prompt).toMatch(/do not skip a tool call.*approval/i);
  });

  it('requires natural language only after tool actions', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toContain('FINAL RESPONSE');
    expect(prompt).toMatch(/after all required tool actions/i);
  });

  it('positions operational rules before subsystems section', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    const rulesIdx = prompt.indexOf('## Operational Rules');
    const subsystemsIdx = prompt.indexOf('## Subsystems');
    expect(rulesIdx).toBeGreaterThan(-1);
    expect(rulesIdx).toBeLessThan(subsystemsIdx);
  });

  it('instructs agent to always attempt tool calls even when approval may be required', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/always attempt the tool call/i);
    expect(prompt).toMatch(/runtime handles approval gating/i);
  });

  it('marks self-modification tool calls as must-execute not must-describe', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/must be EXECUTED.*not described/i);
  });

  // ─── Client-First Architecture ───

  it('includes client-first architecture guidance', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/client-first/i);
    expect(prompt).toMatch(/prefer.*browser/i);
  });

  // ─── Secret Output Prohibition ───

  it('prohibits outputting actual secret values in responses', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/NEVER output.*secret values/i);
  });

  // ─── Communication Style ───

  it('includes communication style guidance', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/communication style/i);
    expect(prompt).toMatch(/direct/i);
    expect(prompt).toMatch(/factual/i);
  });

  it('describes the agent as user-owned assistant', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/user.*owned|owned.*assistant/i);
  });

  // ─── Language ───

  it('instructs the agent to respond in the specified language', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'es' });
    expect(prompt).toMatch(/respond.*language|language.*es/i);
    expect(prompt).toContain('es');
  });
});
