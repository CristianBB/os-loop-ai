/**
 * Cosine similarity between two Float32Array vectors.
 * Returns a value in [-1, 1]. Vectors must have equal length.
 * Returns 0 if either vector has zero magnitude.
 */
export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) {
    throw new Error(
      `Vector length mismatch: ${a.length} vs ${b.length}`,
    );
  }

  let dot = 0;
  let magA = 0;
  let magB = 0;

  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }

  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  if (denom === 0) return 0;
  return dot / denom;
}

/**
 * Ranks candidate vectors by cosine similarity to a query vector.
 * Returns indices and scores sorted by descending similarity, capped at `limit`.
 */
export function rankBySimilarity(
  query: Float32Array,
  candidates: Float32Array[],
  limit: number,
): Array<{ index: number; score: number }> {
  const scored = candidates.map((candidate, index) => ({
    index,
    score: cosineSimilarity(query, candidate),
  }));

  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, limit);
}
