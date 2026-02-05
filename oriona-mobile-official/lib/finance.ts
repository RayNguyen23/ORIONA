/**
 * ORIONA finance formulas (spec-aligned).
 * - Asset: P_i = V_total / N_fragments, MC = P_current × N_fragments
 * - APY (continuous compounding): APY = (1 + r/n)^n - 1, n = 31,536,000
 * - Streaming: D_s = Principal × r / 31,536,000
 */

/** Seconds per year (compounding periods for per-second streaming). */
export const SECONDS_PER_YEAR = 365 * 24 * 60 * 60; // 31_536_000

/**
 * Convert APR (nominal rate, decimal) to APY using continuous-style compounding.
 * APY = (1 + r/n)^n - 1 with n = 31,536,000.
 */
export function aprToApy(aprDecimal: number): number {
  if (aprDecimal <= 0 || !Number.isFinite(aprDecimal)) return 0;
  return Math.pow(1 + aprDecimal / SECONDS_PER_YEAR, SECONDS_PER_YEAR) - 1;
}

/**
 * APR as percentage (e.g. 5 for 5%) to APY percentage for display.
 */
export function aprPercentToApyPercent(aprPercent: number): number {
  if (aprPercent <= 0 || !Number.isFinite(aprPercent)) return 0;
  const apyDecimal = aprToApy(aprPercent / 100);
  return apyDecimal * 100;
}

/**
 * Streaming dividend per second: D_s = Principal × r / 31,536,000.
 * principal: dollar value earning yield.
 * aprDecimal: nominal annual rate as decimal (e.g. 0.05 for 5%).
 */
export function streamingDividendPerSecond(principal: number, aprDecimal: number): number {
  if (principal <= 0 || aprDecimal <= 0 || !Number.isFinite(principal) || !Number.isFinite(aprDecimal))
    return 0;
  return (principal * aprDecimal) / SECONDS_PER_YEAR;
}

/**
 * Initial fragment price: P_i = V_total / N_fragments.
 */
export function initialFragmentPrice(vTotal: number, nFragments: number): number {
  if (nFragments <= 0 || !Number.isFinite(vTotal) || !Number.isFinite(nFragments)) return 0;
  return vTotal / nFragments;
}

/**
 * Current market cap: MC = P_current × N_fragments.
 */
export function marketCap(pCurrent: number, nFragments: number): number {
  if (!Number.isFinite(pCurrent) || !Number.isFinite(nFragments)) return 0;
  return pCurrent * nFragments;
}
