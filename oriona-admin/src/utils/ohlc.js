/**
 * Aggregate raw price history into OHLC (Open, High, Low, Close) buckets.
 * @param {Array<{ price: number, timestamp: string|number|Date }>} priceHistory
 * @param {number} intervalSeconds - Bucket size in seconds (e.g. 1 = per second, 60 = per minute)
 * @returns {Array<{ time: number, timeLabel: string, open: number, high: number, low: number, close: number }>}
 */
export function aggregateToOHLC(priceHistory, intervalSeconds = 1) {
  if (!Array.isArray(priceHistory) || priceHistory.length === 0) return [];
  const intervalMs = intervalSeconds * 1000;
  const buckets = new Map(); // key: floored timestamp ms

  priceHistory.forEach((point) => {
    const price = Number(point.price);
    if (Number.isNaN(price)) return;
    const ts = point.timestamp instanceof Date ? point.timestamp.getTime() : new Date(point.timestamp).getTime();
    const key = Math.floor(ts / intervalMs) * intervalMs;
    if (!buckets.has(key)) {
      buckets.set(key, { open: price, high: price, low: price, close: price, count: 1 });
    } else {
      const b = buckets.get(key);
      b.high = Math.max(b.high, price);
      b.low = Math.min(b.low, price);
      b.close = price;
      b.count += 1;
    }
  });

  const sorted = Array.from(buckets.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([time, b]) => ({
      time,
      timeLabel: new Date(time).toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
    }));
  return sorted;
}

/**
 * Build OHLC array for TradingView Lightweight Charts: { time: unix_seconds, open, high, low, close }.
 * Optionally update the last (current) candle with livePrice for real-time bot updates.
 * @param {Array<{ price: number, timestamp: string|number|Date }>} priceHistory
 * @param {number} intervalSeconds - Candle period in seconds (e.g. 60 = 1 minute)
 * @param {number|null} livePrice - If provided, last candle's close/high/low update dynamically (current candle)
 * @returns {Array<{ time: number, open: number, high: number, low: number, close: number }>}
 */
export function ohlcForLightweightCharts(priceHistory, intervalSeconds = 30, livePrice = null) {
  const raw = aggregateToOHLC(priceHistory, intervalSeconds);
  const intervalMs = intervalSeconds * 1000;
  const result = raw.map((b) => ({
    time: Math.floor(b.time / 1000),
    open: b.open,
    high: b.high,
    low: b.low,
    close: b.close,
  }));
  if (livePrice != null && Number.isFinite(Number(livePrice))) {
    const price = Number(livePrice);
    const now = Date.now();
    const currentBucket = Math.floor(now / intervalMs) * intervalMs;
    const currentTimeSec = Math.floor(currentBucket / 1000);
    const last = result[result.length - 1];
    if (last && last.time === currentTimeSec) {
      result[result.length - 1] = {
        time: last.time,
        open: last.open,
        high: Math.max(last.high, price),
        low: Math.min(last.low, price),
        close: price,
      };
    } else {
      result.push({
        time: currentTimeSec,
        open: last ? last.close : price,
        high: price,
        low: price,
        close: price,
      });
    }
  }
  if (result.length === 0) return [];
  return result;
}
