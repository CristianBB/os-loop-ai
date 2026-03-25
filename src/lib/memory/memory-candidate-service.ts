import type { MemoryCandidateExtraction, MemoryCategory, UUIDv7 } from '@/types';

export interface MemoryWriteInput {
  content: string;
  category: MemoryCategory;
  metadata: Record<string, unknown>;
}

export interface CandidateExtractionConfig {
  minContentLength: number;
  maxContentLength: number;
  allowedCategories: MemoryCategory[];
  defaultConfidence: number;
  defaultImportance: number;
}

export interface AcceptancePolicy {
  minConfidence: number;
  minImportance: number;
  maxMemoriesPerSession: number;
  blockedCategories: MemoryCategory[];
}

export function extractCandidate(
  input: MemoryWriteInput,
  sessionId: UUIDv7,
  messageId: UUIDv7,
  config: CandidateExtractionConfig,
): MemoryCandidateExtraction | null {
  const { content, category, metadata } = input;

  if (content.length < config.minContentLength || content.length > config.maxContentLength) {
    return null;
  }

  if (!config.allowedCategories.includes(category)) {
    return null;
  }

  const confidence =
    typeof metadata.confidence === 'number' ? metadata.confidence : config.defaultConfidence;
  const importance =
    typeof metadata.importance === 'number' ? metadata.importance : config.defaultImportance;

  return { sessionId, messageId, category, content, confidence, importance };
}

export function extractCandidatesFromCheckpoint(
  candidateStrings: string[],
  sessionId: UUIDv7,
  checkpointId: UUIDv7,
  config: CandidateExtractionConfig,
): MemoryCandidateExtraction[] {
  const results: MemoryCandidateExtraction[] = [];

  for (const content of candidateStrings) {
    if (content.length < config.minContentLength || content.length > config.maxContentLength) {
      continue;
    }

    results.push({
      sessionId,
      messageId: checkpointId,
      category: 'checkpoint',
      content,
      confidence: config.defaultConfidence,
      importance: config.defaultImportance,
    });
  }

  return results;
}

export function shouldAcceptCandidate(
  candidate: MemoryCandidateExtraction,
  policy: AcceptancePolicy,
): boolean {
  if (candidate.confidence < policy.minConfidence) return false;
  if (candidate.importance < policy.minImportance) return false;
  if (policy.blockedCategories.includes(candidate.category)) return false;
  return true;
}
