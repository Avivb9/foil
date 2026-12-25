// Small, dependency-free statistics used in reports and the evals page.

/** Wilson score interval for a binomial proportion (95% by default). */
export function wilson(successes: number, n: number, z = 1.96): { p: number; lo: number; hi: number } {
  if (n === 0) return { p: 0, lo: 0, hi: 1 };
  const p = successes / n;
  const denom = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom;
  return { p, lo: Math.max(0, centre - half), hi: Math.min(1, centre + half) };
}

/** Two-proportion z-test (pooled). Returns z and two-sided p-value. */
export function twoProportion(x1: number, n1: number, x2: number, n2: number): { diff: number; z: number; p: number } {
  const p1 = x1 / n1;
  const p2 = x2 / n2;
  const pool = (x1 + x2) / (n1 + n2);
  const se = Math.sqrt(pool * (1 - pool) * (1 / n1 + 1 / n2));
  const z = se === 0 ? 0 : (p2 - p1) / se;
  return { diff: p2 - p1, z, p: 2 * (1 - normCdf(Math.abs(z))) };
}

/**
 * Fisher's exact test, two-sided: how often luck alone would split the "no" answers at
 * least this unevenly between two batches. Exact, so it holds for batches of 5 as well as 20.
 */
export function fisher(k1: number, n1: number, k2: number, n2: number): number {
  const lf = (n: number) => { let s = 0; for (let i = 2; i <= n; i++) s += Math.log(i); return s; };
  const choose = (n: number, k: number) => lf(n) - lf(k) - lf(n - k);
  const k = k1 + k2;
  const total = choose(n1 + n2, k);
  const p = (x: number) => Math.exp(choose(n1, x) + choose(n2, k - x) - total);
  const seen = p(k1) * (1 + 1e-9);
  let sum = 0;
  for (let x = Math.max(0, k - n2); x <= Math.min(k, n1); x++) if (p(x) <= seen) sum += p(x);
  return Math.min(1, sum);
}

export function normCdf(x: number): number {
  // Abramowitz-Stegun 7.1.26
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-(x * x) / 2);
  return x >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

/** Share of items where two label lists agree (same index = same item). */
export function agreement<T>(a: T[], b: T[]): number {
  const n = Math.min(a.length, b.length);
  if (!n) return 0;
  let same = 0;
  for (let i = 0; i < n; i++) if (a[i] === b[i]) same++;
  return same / n;
}

export function mode<T>(xs: T[]): T | undefined {
  const c = new Map<T, number>();
  for (const x of xs) c.set(x, (c.get(x) ?? 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/** Cohen's kappa: agreement between two raters on the same items, corrected for chance. */
export function cohenKappa<T>(a: T[], b: T[]): number {
  const n = Math.min(a.length, b.length);
  if (!n) return 0;
  const cats = [...new Set([...a, ...b])];
  const po = agreement(a, b);
  const pe = cats.reduce((s, c) => s + (a.filter((x) => x === c).length / n) * (b.filter((x) => x === c).length / n), 0);
  return pe === 1 ? 1 : (po - pe) / (1 - pe);
}
