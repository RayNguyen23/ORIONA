import React, { useMemo, memo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, useWindowDimensions } from 'react-native';
import Svg, { Path, Defs, LinearGradient, Stop, Line } from 'react-native-svg';
import { TrendingUp, TrendingDown } from 'lucide-react-native';
import { formatCurrency, formatFragmentPrice, formatPercent } from '@/lib/format';

const MAX_POINTS = 64;
const CHART_PLOT_HEIGHT = 180;
const Y_AXIS_WIDTH = 52;
const X_AXIS_HEIGHT = 24;
const PLOT_PAD_LEFT = 8;
const PLOT_PAD_RIGHT = 8;
const PLOT_PAD_TOP = 8;
const PLOT_PAD_BOTTOM = 8;
const GRID_LINES = 4;
const CHART_SCROLL_MIN_WIDTH = 400;
/** Minimum Y range as fraction of price so scale doesn't collapse when price is flat or jump on every live tick */
const MIN_RANGE_PERCENT = 0.02;
/** Extra padding so live updates don't rescale every tick */
const RANGE_PADDING = 1.08;

export type TimeframeKey = '1D' | '1W' | '1M' | '1Y';

const TIMEFRAMES: { key: TimeframeKey; label: string; ms: number }[] = [
  { key: '1D', label: '1D', ms: 24 * 60 * 60 * 1000 },
  { key: '1W', label: '1W', ms: 7 * 24 * 60 * 60 * 1000 },
  { key: '1M', label: '1M', ms: 30 * 24 * 60 * 60 * 1000 },
  { key: '1Y', label: '1Y', ms: 365 * 24 * 60 * 60 * 1000 },
];

interface PriceChartProps {
  data: Array<{ price: number; timestamp?: string | number }>;
  currentPrice: number;
  assetPrice?: number;
  height?: number;
  width?: number;
}

function toMs(ts: string | number | undefined): number {
  if (ts == null) return 0;
  if (typeof ts === 'number') return ts < 1e12 ? ts * 1000 : ts;
  const d = new Date(ts).getTime();
  return Number.isNaN(d) ? 0 : d;
}

function formatTimeLabel(ms: number, timeframe: TimeframeKey): string {
  const d = new Date(ms);
  if (timeframe === '1D') return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  if (timeframe === '1W' || timeframe === '1M') return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
}

function PriceChartInner({ data, currentPrice, assetPrice }: PriceChartProps) {
  const { width: winWidth } = useWindowDimensions();
  const [timeframe, setTimeframe] = useState<TimeframeKey>('1D');

  const plotWidth = useMemo(
    () => Math.max(CHART_SCROLL_MIN_WIDTH, (winWidth ?? 360) - 32 - 40 - Y_AXIS_WIDTH),
    [winWidth]
  );
  const plotInnerW = plotWidth - PLOT_PAD_LEFT - PLOT_PAD_RIGHT;
  const plotInnerH = CHART_PLOT_HEIGHT - PLOT_PAD_TOP - PLOT_PAD_BOTTOM;

  const filteredData = useMemo(() => {
    if (!data?.length) return [];
    const now = Date.now();
    const cutoff = now - (TIMEFRAMES.find((t) => t.key === timeframe)?.ms ?? 24 * 60 * 60 * 1000);
    return data.filter((d) => toMs(d.timestamp) >= cutoff);
  }, [data, timeframe]);

  const displayData = useMemo(() => {
    const raw = filteredData.length > 0 ? filteredData : data ?? [];
    return [...raw].sort((a, b) => toMs(a.timestamp) - toMs(b.timestamp));
  }, [filteredData, data]);

  const chartResult = useMemo(() => {
    if (!displayData?.length) {
      const p = currentPrice;
      return {
        pathD: '',
        areaD: '',
        minP: p,
        maxP: p,
        initialPrice: p,
        lastPrice: p,
        isPositive: true,
        displayPrice: assetPrice ?? p,
        changePercent: 0,
        startTs: 0,
        endTs: 0,
        yTicks: [p] as number[],
      };
    }

    const sampled =
      displayData.length <= MAX_POINTS
        ? displayData
        : displayData.filter((_, i) => i % Math.ceil(displayData.length / MAX_POINTS) === 0 || i === displayData.length - 1);
    const prices = sampled.map((d) => d.price);
    const rawMin = Math.min(...prices, currentPrice);
    const rawMax = Math.max(...prices, currentPrice);
    const mid = (rawMin + rawMax) / 2;
    const rawRange = rawMax - rawMin;
    const minRange = Math.max(Math.abs(mid) * MIN_RANGE_PERCENT, 1e-10);
    const range = Math.max(rawRange * RANGE_PADDING, minRange);
    const minP = mid - range / 2;
    const maxP = mid + range / 2;

    const pts = sampled.map((d, i) => {
      const x = PLOT_PAD_LEFT + (i / (sampled.length - 1 || 1)) * plotInnerW;
      const y = PLOT_PAD_TOP + plotInnerH - ((d.price - minP) / range) * plotInnerH;
      return { x, y };
    });

    let pathD = '';
    let areaD = '';
    if (pts.length > 0) {
      pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
      const last = pts[pts.length - 1];
      const first = pts[0];
      areaD = `${pathD} L ${last.x} ${PLOT_PAD_TOP + plotInnerH} L ${first.x} ${PLOT_PAD_TOP + plotInnerH} Z`;
    }

    const initialPrice = displayData[0]?.price ?? currentPrice;
    const lastPrice = displayData[displayData.length - 1]?.price ?? currentPrice;
    const changePercent = initialPrice > 0 ? ((lastPrice - initialPrice) / initialPrice) * 100 : 0;
    const startTs = toMs(displayData[0]?.timestamp);
    const endTs = toMs(displayData[displayData.length - 1]?.timestamp);

    const yTicks: number[] = [];
    for (let i = 0; i <= GRID_LINES; i++) {
      yTicks.push(minP + (range * i) / GRID_LINES);
    }

    return {
      pathD,
      areaD,
      minP,
      maxP,
      initialPrice,
      lastPrice,
      isPositive: lastPrice >= initialPrice,
      displayPrice: assetPrice ?? currentPrice,
      changePercent,
      startTs,
      endTs,
      yTicks,
    };
  }, [displayData, currentPrice, assetPrice, plotInnerW, plotInnerH]);

  const hasData = displayData.length > 0;
  const { minP, maxP, yTicks } = chartResult;

  if (!hasData) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>No price history yet</Text>
      </View>
    );
  }

  const gridLines = useMemo(() => {
    const lines: { x1: number; y1: number; x2: number; y2: number }[] = [];
    for (let i = 1; i < GRID_LINES; i++) {
      const y = PLOT_PAD_TOP + (plotInnerH * i) / GRID_LINES;
      lines.push({ x1: PLOT_PAD_LEFT, y1: y, x2: PLOT_PAD_LEFT + plotInnerW, y2: y });
    }
    for (let i = 1; i < 4; i++) {
      const x = PLOT_PAD_LEFT + (plotInnerW * i) / 4;
      lines.push({ x1: x, y1: PLOT_PAD_TOP, x2: x, y2: PLOT_PAD_TOP + plotInnerH });
    }
    return lines;
  }, [plotInnerW, plotInnerH]);

  return (
    <View style={styles.wrap}>
      <View style={styles.topRow}>
        <View>
          <Text style={styles.value}>{formatCurrency(chartResult.displayPrice)}</Text>
          <Text style={styles.unit}>USD</Text>
        </View>
        <View style={[styles.changeBadge, chartResult.isPositive ? styles.changeUp : styles.changeDown]}>
          {chartResult.isPositive ? <TrendingUp size={14} color="#34C759" /> : <TrendingDown size={14} color="#FF3B30" />}
          <Text style={[styles.changeText, chartResult.isPositive ? styles.changeUpText : styles.changeDownText]}>
            {formatPercent(chartResult.changePercent, { signed: true })}
          </Text>
        </View>
      </View>

      <View style={styles.timeframeRow}>
        {TIMEFRAMES.map((t) => (
          <TouchableOpacity
            key={t.key}
            style={[styles.timeframeBtn, timeframe === t.key && styles.timeframeBtnActive]}
            onPress={() => setTimeframe(t.key)}
            activeOpacity={0.7}
          >
            <Text style={[styles.timeframeBtnText, timeframe === t.key && styles.timeframeBtnTextActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Chart area: fixed Y-axis + scrollable plot + fixed X-axis */}
      <View style={styles.chartArea}>
        {/* Left: fixed Y-axis (price scale) */}
        <View style={styles.yAxis}>
          {yTicks
            .slice()
            .reverse()
            .map((price, i) => (
              <Text key={i} style={styles.yAxisLabel} numberOfLines={1}>
                {formatFragmentPrice(price)}
              </Text>
            ))}
        </View>

        {/* Center: only the plot scrolls horizontally */}
        <View style={styles.plotWrapper}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={true}
            contentContainerStyle={styles.plotScrollContent}
            style={styles.plotScrollView}
          >
            <Svg width={plotWidth} height={CHART_PLOT_HEIGHT} style={styles.plotSvg}>
              <Defs>
                <LinearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={chartResult.isPositive ? '#22c55e' : '#ef4444'} stopOpacity="0.25" />
                  <Stop offset="1" stopColor={chartResult.isPositive ? '#22c55e' : '#ef4444'} stopOpacity="0" />
                </LinearGradient>
              </Defs>
              {/* Grid */}
              {gridLines.map((g, i) => (
                <Line key={i} x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2} stroke="#E5E7EB" strokeWidth={1} />
              ))}
              {/* Area fill */}
              {chartResult.areaD ? <Path d={chartResult.areaD} fill="url(#priceFill)" /> : null}
              {/* Line */}
              {chartResult.pathD ? (
                <Path
                  d={chartResult.pathD}
                  fill="none"
                  stroke={chartResult.isPositive ? '#22c55e' : '#ef4444'}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}
            </Svg>
          </ScrollView>
        </View>
      </View>

      {/* Fixed X-axis (time) - does not scroll */}
      <View style={styles.xAxis}>
        <Text style={styles.xAxisLabel}>{chartResult.startTs ? formatTimeLabel(chartResult.startTs, timeframe) : '—'}</Text>
        <Text style={styles.xAxisLabel}>{chartResult.endTs ? formatTimeLabel(chartResult.endTs, timeframe) : '—'}</Text>
      </View>
    </View>
  );
}

export default memo(PriceChartInner);

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    flexShrink: 1,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  value: {
    fontSize: 22,
    fontWeight: '700',
    color: '#1F1F1F',
  },
  unit: {
    fontSize: 12,
    color: '#6F6F6F',
    marginTop: 2,
    fontWeight: '500',
  },
  changeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
  },
  changeUp: {
    backgroundColor: 'rgba(34, 197, 94, 0.12)',
  },
  changeDown: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
  },
  changeText: {
    fontSize: 13,
    fontWeight: '600',
  },
  changeUpText: {
    color: '#22c55e',
  },
  changeDownText: {
    color: '#ef4444',
  },
  timeframeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  timeframeBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#F3F4F6',
  },
  timeframeBtnActive: {
    backgroundColor: '#6366f1',
  },
  timeframeBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6B7280',
  },
  timeframeBtnTextActive: {
    color: '#FFFFFF',
  },
  chartArea: {
    flexDirection: 'row',
    backgroundColor: '#F9FAFB',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
    paddingVertical: 8,
    paddingLeft: 4,
  },
  yAxis: {
    width: Y_AXIS_WIDTH,
    height: CHART_PLOT_HEIGHT,
    justifyContent: 'space-between',
    paddingVertical: PLOT_PAD_TOP,
    paddingRight: 4,
  },
  yAxisLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#6B7280',
    fontVariant: ['tabular-nums'],
  },
  plotWrapper: {
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
  },
  plotScrollView: {
    flex: 1,
    overflow: 'hidden',
  },
  plotScrollContent: {
    paddingRight: 8,
  },
  plotSvg: {
    backgroundColor: 'transparent',
  },
  xAxis: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
    paddingLeft: Y_AXIS_WIDTH + 8,
    paddingRight: 12,
  },
  xAxisLabel: {
    fontSize: 10,
    fontWeight: '500',
    color: '#6B7280',
    fontVariant: ['tabular-nums'],
  },
  empty: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
    color: '#6F6F6F',
  },
});
