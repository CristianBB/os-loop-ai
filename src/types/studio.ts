// ---------------------------------------------------------------------------
// Studio Domain Types
// ---------------------------------------------------------------------------
// Client-side type definitions mirroring the startup-product-studio skill's
// workspace state structure stored in SkillWorkspace.state.
// ---------------------------------------------------------------------------

export type PhaseId =
  | 'discovery'
  | 'roadmap-definition'
  | 'product-definition'
  | 'ux-definition'
  | 'architecture-definition'
  | 'implementation-phase'
  | 'qa-validation'
  | 'release-readiness';

export type RoleId =
  | 'ceo'
  | 'product-manager'
  | 'ux-ui'
  | 'software-architect'
  | 'developer'
  | 'qa';

export type GateDecision = 'approve' | 'reject' | 'revise' | 'pause' | 'cancel';

export type CodeProjectType = 'web' | 'mobile' | 'backend' | 'worker' | 'infra' | 'shared' | 'docs';

// ---------------------------------------------------------------------------
// Workspace State
// ---------------------------------------------------------------------------

export interface StudioState {
  studioName: string;
  projects: ProjectRecord[];
  activeProjectId: string | null;
  createdAt: string;
}

export interface ProjectRecord {
  id: string;
  name: string;
  description: string;
  currentPhase: PhaseId;
  completedPhases: PhaseId[];
  roadmap: RoadmapEntry[] | null;
  codeProjects: CodeProject[];
  artifactIds: string[];
  businessContext: BusinessContext | null;
  targetUsers: UserPersona[];
  constraints: Constraints;
  implementationStatus: ImplementationStatus | null;
  validationHistory: ValidationEntry[];
  roadmapVersions: RoadmapVersion[];
  createdAt: string;
  updatedAt: string;
}

export interface RoadmapEntry {
  phase: PhaseId;
  milestones: string[];
  deliverables: string[];
  estimatedDuration: string;
  dependencies: string[];
}

export type CodeProjectBootstrapStatus = 'pending' | 'git_initialized' | 'claude_configured' | 'ready';

export interface CodeProject {
  id: string;
  name: string;
  type: CodeProjectType;
  techStack: string;
  repoPath: string | null;
  bootstrapStatus: CodeProjectBootstrapStatus | null;
  bootstrapBridgeJobId: string | null;
}

export interface BusinessContext {
  industry: string;
  marketSegment: string;
  revenueModel: string;
  competitiveAdvantage: string;
}

export interface UserPersona {
  persona: string;
  description: string;
  painPoints: string[];
}

export interface Constraints {
  timeline: string | null;
  budget: string | null;
  technical: string[];
  regulatory: string[];
}

export interface ImplementationExecutionPhase {
  id: string;
  label: string;
  goals: string[];
  targetCodeProjectIds: string[];
  status: 'pending' | 'running' | 'waiting_approval' | 'completed' | 'failed';
  bridgeJobIds: string[];
}

export interface ImplementationStatus {
  totalTasks: number;
  completedTasks: number;
  currentIteration: number;
  totalIterationsPlanned: number;
  blockers: string[];
  executionPhases: ImplementationExecutionPhase[];
  activeExecutionPhaseIndex: number | null;
  roadmapPhaseRecords: ImplementationPhaseRecord[];
  activeRoadmapPhaseIndex: number | null;
}

export interface ValidationEntry {
  phase: PhaseId;
  decision: GateDecision;
  feedback: string | null;
  timestamp: string;
}

// ---------------------------------------------------------------------------
// Roadmap Versioning
// ---------------------------------------------------------------------------

export interface RoadmapVersion {
  id: string;
  version: number;
  entries: RoadmapEntry[];
  createdAt: string;
  decision: GateDecision | null;
}

// ---------------------------------------------------------------------------
// Per-Roadmap-Phase Implementation Tracking
// ---------------------------------------------------------------------------

export type RoadmapPhaseStatus =
  | 'not_started'
  | 'planning'
  | 'plan_approved'
  | 'implementing'
  | 'qa_validating'
  | 'pm_reviewing'
  | 'user_reviewing'
  | 'completed'
  | 'failed';

export interface ImplementationPhaseRecord {
  id: string;
  roadmapEntryPhase: PhaseId;
  label: string;
  status: RoadmapPhaseStatus;
  planArtifactId: string | null;
  implementationReportArtifactId: string | null;
  qaReportArtifactId: string | null;
  pmAlignmentDecision: GateDecision | null;
  userDecision: GateDecision | null;
  bridgeJobIds: string[];
}

// ---------------------------------------------------------------------------
// User Redirection
// ---------------------------------------------------------------------------

export type UserRedirectionAction =
  | 'redefine-roadmap'
  | 'redefine-phase'
  | 'reorder-phases'
  | 'reduce-scope'
  | 'expand-scope'
  | 'pivot'
  | 'change-priorities'
  | 'pause'
  | 'continue'
  | 'stop';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const PHASE_ORDER: readonly PhaseId[] = [
  'discovery',
  'roadmap-definition',
  'product-definition',
  'ux-definition',
  'architecture-definition',
  'implementation-phase',
  'qa-validation',
  'release-readiness',
] as const;

export const PHASE_ROLE_MAP: Record<PhaseId, RoleId> = {
  'discovery': 'ceo',
  'roadmap-definition': 'product-manager',
  'product-definition': 'product-manager',
  'ux-definition': 'ux-ui',
  'architecture-definition': 'software-architect',
  'implementation-phase': 'developer',
  'qa-validation': 'qa',
  'release-readiness': 'product-manager',
};

export const PHASE_LABELS: Record<PhaseId, string> = {
  'discovery': 'Discovery',
  'roadmap-definition': 'Roadmap Definition',
  'product-definition': 'Product Definition',
  'ux-definition': 'UX Definition',
  'architecture-definition': 'Architecture Definition',
  'implementation-phase': 'Implementation',
  'qa-validation': 'QA Validation',
  'release-readiness': 'Release Readiness',
};

export const ROLE_LABELS: Record<RoleId, string> = {
  'ceo': 'CEO',
  'product-manager': 'Product Manager',
  'ux-ui': 'UX/UI Designer',
  'software-architect': 'Software Architect',
  'developer': 'Developer',
  'qa': 'QA Lead',
};

export const CODE_PROJECT_TYPE_LABELS: Record<CodeProjectType, string> = {
  'web': 'Web Application',
  'mobile': 'Mobile Application',
  'backend': 'Backend API',
  'worker': 'Background Worker',
  'infra': 'Infrastructure',
  'shared': 'Shared Library',
  'docs': 'Documentation',
};

// ---------------------------------------------------------------------------
// Canonical Roadmap Artifact Content
// ---------------------------------------------------------------------------

export interface RoadmapProductSummary {
  description: string;
  targetUsers: string[];
  coreValueProposition: string;
}

export interface RoadmapProductScope {
  included: string[];
  excluded: string[];
}

export interface RoadmapProjectTopologyEntry {
  projectId: string;
  name: string;
  purpose: string;
  techConsiderations: string[];
}

export type RoadmapPhaseRiskLevel = 'low' | 'medium' | 'high';
export type RoadmapPhaseComplexity = 'low' | 'medium' | 'high';

export interface RoadmapPhase {
  id: string;
  name: string;
  description: string;
  goals: string[];
  deliverables: string[];
  involvedProjects: string[];
  dependencies: string[];
  riskLevel: RoadmapPhaseRiskLevel;
  estimatedComplexity: RoadmapPhaseComplexity;
  validationCriteria: string[];
}

export interface RoadmapMilestone {
  id: string;
  name: string;
  description: string;
  phaseIds: string[];
  successCriteria: string[];
}

export interface RoadmapArtifactContent {
  projectId: string;
  projectName: string;
  productSummary: RoadmapProductSummary;
  productScope: RoadmapProductScope;
  projectTopology: RoadmapProjectTopologyEntry[];
  phases: RoadmapPhase[];
  milestones: RoadmapMilestone[];
  assumptions: string[];
  openQuestions: string[];
  generatedAt: string;
}

export function isRoadmapArtifactContent(content: Record<string, unknown>): content is RoadmapArtifactContent {
  return (
    content !== null &&
    typeof content === 'object' &&
    typeof content.productSummary === 'object' &&
    content.productSummary !== null &&
    typeof content.productScope === 'object' &&
    content.productScope !== null &&
    Array.isArray(content.projectTopology) &&
    Array.isArray(content.phases) &&
    Array.isArray(content.milestones) &&
    Array.isArray(content.assumptions) &&
    Array.isArray(content.openQuestions)
  );
}
