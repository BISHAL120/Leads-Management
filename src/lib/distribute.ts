export function distributeEvenly(total: number, buckets: number): number[] {
  const N = Math.max(0, Math.floor(total));
  const M = Math.max(0, Math.floor(buckets));
  if (M <= 0) return [];
  const base = Math.floor(N / M);
  const rem = N % M;
  const result = new Array(M).fill(0).map((_, i) => (i < rem ? base + 1 : base));
  return result;
}

export function buildQuickSelectOptions(unassignedCount: number): number[] {
  const n = Math.max(0, unassignedCount);
  const percents = [0.05, 0.1, 0.2, 0.3, 0.5];
  const options = percents
    .map((p) => Math.max(1, Math.round(n * p)))
    .filter((v) => v > 0);
  // Deduplicate and sort ascending
  return Array.from(new Set(options)).sort((a, b) => a - b);
}