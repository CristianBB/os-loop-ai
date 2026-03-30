import type { EmbeddingProvider } from '@/types/providers';
import { cosineSimilarity } from '@/lib/memory/vector-math';

export interface SkillSummary {
  id: string;
  name: string;
  slug: string;
  description: string;
  capabilities: string[];
  inputSchema: Record<string, unknown>;
  hasViews: boolean;
  workspaceSupport: string;
  executionMode: string;
  bridgeRequirement: string;
}

export interface SkillSearchResult {
  skills: Array<{
    id: string;
    name: string;
    slug: string;
    description: string;
    capabilities: string[];
    inputSchema: Record<string, unknown>;
    hasViews: boolean;
    workspaceSupport: string;
    executionMode: string;
    bridgeRequirement: string;
    score: number;
  }>;
}

const LEXICAL_WEIGHT = 0.4;
const SEMANTIC_WEIGHT = 0.6;

/**
 * Compute a lexical relevance score (0-1) for a query against a skill.
 * Takes the max of all applicable match types.
 */
export function computeLexicalScore(
  query: string,
  skill: { name: string; description: string; capabilities: string[] },
): number {
  const lowerQuery = query.toLowerCase();
  const lowerName = skill.name.toLowerCase();
  const lowerDesc = skill.description.toLowerCase();
  const lowerCaps = skill.capabilities.map((c) => c.toLowerCase());

  let maxScore = 0;

  // Exact name match
  if (lowerName === lowerQuery) {
    return 1.0;
  }

  // Name contains query
  if (lowerName.includes(lowerQuery)) {
    maxScore = Math.max(maxScore, 0.7);
  }

  // Any capability contains query
  if (lowerCaps.some((c) => c.includes(lowerQuery))) {
    maxScore = Math.max(maxScore, 0.5);
  }

  // Description contains query
  if (lowerDesc.includes(lowerQuery)) {
    maxScore = Math.max(maxScore, 0.4);
  }

  // Token overlap: split query into tokens and check how many appear
  const queryTokens = lowerQuery.split(/[\s\-_]+/).filter((t) => t.length > 1);
  if (queryTokens.length > 0) {
    const searchText = `${lowerName} ${lowerDesc} ${lowerCaps.join(' ')}`;
    let matched = 0;
    for (const token of queryTokens) {
      if (searchText.includes(token)) {
        matched++;
      }
    }
    const tokenScore = (matched / queryTokens.length) * 0.3;
    maxScore = Math.max(maxScore, tokenScore);
  }

  return maxScore;
}

function buildSearchableText(skill: SkillSummary): string {
  return `${skill.name} ${skill.description} ${skill.capabilities.join(' ')}`;
}

/**
 * Hybrid semantic + lexical search over installed skills.
 * Returns results sorted by combined score descending, capped at `limit`.
 */
export async function searchInstalledSkills(
  query: string,
  skills: SkillSummary[],
  embeddingProvider: EmbeddingProvider,
  limit: number,
): Promise<SkillSearchResult> {
  if (skills.length === 0) {
    return { skills: [] };
  }

  // Compute embeddings: query + all skill texts
  const skillTexts = skills.map(buildSearchableText);
  const allTexts = [query, ...skillTexts];
  const embeddings = await embeddingProvider.embedBatch(allTexts);
  const queryEmbedding = embeddings[0];
  const skillEmbeddings = embeddings.slice(1);

  // Score each skill
  const scored = skills.map((skill, i) => {
    const lexicalScore = computeLexicalScore(query, skill);
    const semanticScore = Math.max(0, cosineSimilarity(queryEmbedding, skillEmbeddings[i]));
    const combinedScore = LEXICAL_WEIGHT * lexicalScore + SEMANTIC_WEIGHT * semanticScore;

    return {
      id: skill.id,
      name: skill.name,
      slug: skill.slug,
      description: skill.description,
      capabilities: skill.capabilities,
      inputSchema: skill.inputSchema,
      hasViews: skill.hasViews,
      workspaceSupport: skill.workspaceSupport,
      executionMode: skill.executionMode,
      bridgeRequirement: skill.bridgeRequirement,
      score: Math.round(combinedScore * 1000) / 1000, // 3 decimal places
    };
  });

  // Sort descending by score and cap at limit
  scored.sort((a, b) => b.score - a.score);

  return { skills: scored.slice(0, limit) };
}
