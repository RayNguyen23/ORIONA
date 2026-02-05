/**
 * Professional finance formatting for ORIONA.
 * Consistent currency, percent, and compact number display.
 */

/** Platform trading fee rate (2.5%) — must match server tradeController. */
export const TRADE_FEE_RATE = 0.025;

export type CurrencyOptions = {
  /** Min decimal places (default: 2 for currency). */
  minDecimals?: number;
  /** Max decimal places (default: 2 for currency, 4 for fragment price). */
  maxDecimals?: number;
  /** Show thousands separator (default: true). */
  useGrouping?: boolean;
  /** Currency symbol (default: '$'). */
  symbol?: string;
  /** Allow negative amounts (default: false, clamp to 0). */
  signed?: boolean;
};

/**
 * Format amount as currency: $1,234.56.
 * Use min/max decimals for consistency (e.g. 2 for USD, 4 for small fragment prices).
 */
export function formatCurrency(
  amount: number,
  options: CurrencyOptions = {}
): string {
  if (!Number.isFinite(amount)) return '$0.00';
  const {
    minDecimals = 2,
    maxDecimals = 2,
    useGrouping = true,
    symbol = '$',
    signed = false,
  } = options;
  const value = signed ? amount : Math.max(0, amount);
  const absValue = Math.abs(value);
  const minF = minDecimals;
  const maxF = maxDecimals;
  const minimumFractionDigits = Math.min(minF, maxF);
  const maximumFractionDigits = maxF;
  const formatted = absValue.toLocaleString('en-US', {
    minimumFractionDigits,
    maximumFractionDigits,
    useGrouping,
  });
  const prefix = signed && value < 0 ? '-' : signed && value > 0 ? '+' : '';
  return `${prefix}${symbol}${formatted}`;
}

/**
 * Format fragment price (small decimals): $0.0123 or $1.2345.
 */
export function formatFragmentPrice(price: number): string {
  if (!Number.isFinite(price) || price < 0) return '$0.0000';
  if (price >= 1000) return formatCurrency(price, { minDecimals: 2, maxDecimals: 2 });
  if (price >= 1) return formatCurrency(price, { minDecimals: 2, maxDecimals: 4 });
  if (price >= 0.01) return formatCurrency(price, { minDecimals: 4, maxDecimals: 4 });
  return formatCurrency(price, { minDecimals: 6, maxDecimals: 6 });
}

/**
 * Format percent: 5.25% or +5.25%.
 */
export function formatPercent(value: number, options?: { signed?: boolean; decimals?: number }): string {
  if (!Number.isFinite(value)) return '0.00%';
  const decimals = options?.decimals ?? 2;
  const signed = options?.signed ?? false;
  const n = value < 0 ? 0 : value;
  const s = n.toFixed(decimals);
  const prefix = signed && value > 0 ? '+' : signed && value < 0 ? '' : '';
  return `${prefix}${s}%`;
}

/**
 * Compact format for large numbers: 1.2K, 1.5M, 2.3B.
 */
export function formatCompact(amount: number, options?: { decimals?: number }): string {
  if (!Number.isFinite(amount) || amount < 0) return '$0';
  const decimals = options?.decimals ?? 1;
  if (amount >= 1e9) return `$${(amount / 1e9).toFixed(decimals)}B`;
  if (amount >= 1e6) return `$${(amount / 1e6).toFixed(decimals)}M`;
  if (amount >= 1e3) return `$${(amount / 1e3).toFixed(decimals)}K`;
  return formatCurrency(amount, { minDecimals: 0, maxDecimals: 2 });
}

/**
 * Format integer count (fragments, trades): 1,234 with optional compact for large.
 */
export function formatCount(count: number, compactIfOver = 10000): string {
  if (!Number.isFinite(count) || count < 0) return '0';
  if (compactIfOver > 0 && count >= compactIfOver) {
    if (count >= 1e6) return `${(count / 1e6).toFixed(1)}M`;
    if (count >= 1e3) return `${(count / 1e3).toFixed(1)}K`;
  }
  return Math.floor(count).toLocaleString('en-US');
}

/** Fee amount from gross (e.g. subtotal × TRADE_FEE_RATE). */
export function feeAmount(subtotal: number): number {
  if (!Number.isFinite(subtotal) || subtotal <= 0) return 0;
  return Math.round(subtotal * TRADE_FEE_RATE * 100) / 100;
}

/** Buy total: subtotal + fee. */
export function buyTotal(quantity: number, pricePerFragment: number): { subtotal: number; fee: number; total: number } {
  const subtotal = Math.round(quantity * pricePerFragment * 100) / 100;
  const fee = feeAmount(subtotal);
  return { subtotal, fee, total: subtotal + fee };
}

/** Sell net: subtotal - fee. */
export function sellNet(quantity: number, pricePerFragment: number): { subtotal: number; fee: number; net: number } {
  const subtotal = Math.round(quantity * pricePerFragment * 100) / 100;
  const fee = feeAmount(subtotal);
  return { subtotal, fee, net: Math.max(0, subtotal - fee) };
}
