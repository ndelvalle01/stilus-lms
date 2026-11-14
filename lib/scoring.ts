// Linear recency: the oldest attempt has weight 1, the next 2, and so on.
export function weightedScore(scores: number[]): number | null {
  if (scores.length === 0) return null;
  let weighted = 0;
  let weights = 0;
  scores.forEach((score, i) => {
    const weight = i + 1;
    weighted += weight * score;
    weights += weight;
  });
  return weighted / weights;
}
