import React, { useMemo, memo, useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { WebView } from 'react-native-webview';
import { TrendingUp, TrendingDown } from 'lucide-react-native';
import { formatCurrency, formatPercent } from '@/lib/format';

const LIGHTWEIGHT_CHARTS_CDN =
  'https://unpkg.com/lightweight-charts@4.2.0/dist/lightweight-charts.standalone.production.js';

const TIMEFRAMES = [
  { key: '1D', label: '1D', ms: 24 * 60 * 60 * 1000 },
  { key: '1W', label: '1W', ms: 7 * 24 * 60 * 60 * 1000 },
  { key: '1M', label: '1M', ms: 30 * 24 * 60 * 60 * 1000 },
  { key: '1Y', label: '1Y', ms: 365 * 24 * 60 * 60 * 1000 },
] as const;

interface ChartDataPoint {
  price: number;
  timestamp?: string | number;
}

interface TradingViewChartProps {
  data: ChartDataPoint[];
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

function buildChartHtml(
  data: { time: number; value: number }[],
  height: number,
  isPositive: boolean
): string {
  const lineColor = isPositive ? '#22c55e' : '#ef4444';
  const topColor = isPositive ? '#22c55e' : '#ef4444';
  const bottomColor = isPositive ? 'rgba(34, 197, 94, 0.1)' : 'rgba(239, 68, 68, 0.1)';
  const dataJson = JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
  return `
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { width: 100%; height: 100%; overflow: hidden; background: #F9FAFB; }
    #chart { width: 100%; height: 100%; }
  </style>
</head>
<body>
  <div id="chart" style="width:100%;height:${height}px;"><\/div>
  <script>
    (function() {
      var raw = ${dataJson};
      if (!raw || raw.length === 0) return;
      var chartHeight = ${height};
      var script = document.createElement('script');
      script.src = '${LIGHTWEIGHT_CHARTS_CDN}';
      script.onload = function() {
        var container = document.getElementById('chart');
        if (!container || typeof LightweightCharts === 'undefined') return;
        var chart = LightweightCharts.createChart(container, {
          width: container.clientWidth,
          height: chartHeight,
          layout: {
            background: { type: 'solid', color: '#F9FAFB' },
            textColor: '#6B7280',
            fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
            fontSize: 11,
          },
          grid: {
            vertLines: { color: '#E5E7EB' },
            horzLines: { color: '#E5E7EB' },
          },
          rightPriceScale: {
            borderColor: '#E5E7EB',
            scaleMargins: { top: 0.1, bottom: 0.15 },
          },
          timeScale: {
            borderColor: '#E5E7EB',
            timeVisible: true,
            secondsVisible: false,
          },
          crosshair: { vertLine: { color: '#6366f1' }, horzLine: { color: '#6366f1' } },
        });
        var areaSeries = chart.addAreaSeries({
          lineColor: '${lineColor}',
          topColor: '${topColor}',
          bottomColor: '${bottomColor}',
          lineWidth: 2,
          crosshairMarkerVisible: true,
          crosshairMarkerRadius: 4,
          crosshairMarkerBorderColor: '#fff',
          crosshairMarkerBackgroundColor: '${lineColor}',
        });
        areaSeries.setData(raw);
        chart.timeScale().fitContent();
        window.__chart = chart;
        window.__areaSeries = areaSeries;
        window.__updateChartData = function(dataJson) {
          try {
            var data = typeof dataJson === 'string' ? JSON.parse(dataJson) : dataJson;
            if (window.__areaSeries && Array.isArray(data) && data.length > 0) {
              window.__areaSeries.setData(data);
              window.__chart.timeScale().fitContent();
            }
          } catch (e) {}
        };
        function resize() {
          if (container && container.clientWidth) chart.applyOptions({ width: container.clientWidth });
        }
        window.addEventListener('resize', resize);
      };
      document.head.appendChild(script);
    })();
  <\/script>
</body>
</html>`;
}

function TradingViewChartInner({
  data,
  currentPrice,
  assetPrice,
  height = 260,
}: TradingViewChartProps) {
  const [timeframe, setTimeframe] = useState<(typeof TIMEFRAMES)[number]['key']>('1D');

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

  const { chartData, hasData, isPositive, displayPrice, changePercent, html } = useMemo(() => {
    if (displayData.length === 0) {
      return { chartData: [], hasData: false, isPositive: true, displayPrice: assetPrice ?? currentPrice, changePercent: 0, html: '' };
    }
    const initialPrice = displayData[0]?.price ?? currentPrice;
    const lastPrice = displayData[displayData.length - 1]?.price ?? currentPrice;
    const chartData = displayData.map((d) => ({
      time: Math.floor(toMs(d.timestamp) / 1000) as number,
      value: d.price,
    }));
    const isPositive = lastPrice >= initialPrice;
    const changePercent = initialPrice > 0 ? ((lastPrice - initialPrice) / initialPrice) * 100 : 0;
    const displayPrice = assetPrice ?? currentPrice;
    const html = buildChartHtml(chartData, height, isPositive);
    return { chartData, hasData: true, isPositive, displayPrice, changePercent, html };
  }, [displayData, currentPrice, assetPrice, height]);

  const [chartHtml, setChartHtml] = useState('');
  const webViewRef = useRef<WebView>(null);
  const lastInjectRef = useRef<{ length: number; time: number }>({ length: 0, time: 0 });
  const LIVE_UPDATE_THROTTLE_MS = 4000;

  useEffect(() => {
    if (hasData && html) setChartHtml(html);
  }, [timeframe, hasData]);

  useEffect(() => {
    if (!hasData || chartData.length === 0) return;
    const now = Date.now();
    const { length, time } = lastInjectRef.current;
    const shouldInject =
      chartData.length > length &&
      (time === 0 || now - time >= LIVE_UPDATE_THROTTLE_MS);
    if (!shouldInject) return;
    const script = `(function(){
      if (window.__updateChartData) {
        window.__updateChartData(${JSON.stringify(JSON.stringify(chartData))});
      }
    })(); true;`;
    webViewRef.current?.injectJavaScript(script);
    lastInjectRef.current = { length: chartData.length, time: now };
  }, [chartData, hasData]);

  useEffect(() => {
    lastInjectRef.current = { length: chartData.length, time: Date.now() };
  }, [timeframe]);

  if (!hasData || !html) {
    return (
      <View style={styles.wrap}>
        <Text style={styles.emptyText}>No price history yet</Text>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.topRow}>
        <View>
          <Text style={styles.value}>{formatCurrency(displayPrice)}</Text>
          <Text style={styles.unit}>USD</Text>
        </View>
        <View style={[styles.changeBadge, isPositive ? styles.changeUp : styles.changeDown]}>
          {isPositive ? <TrendingUp size={14} color="#22c55e" /> : <TrendingDown size={14} color="#ef4444" />}
          <Text style={[styles.changeText, isPositive ? styles.changeUpText : styles.changeDownText]}>
            {formatPercent(changePercent, { signed: true })}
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
      <View style={[styles.chartContainer, { height }]}>
        {chartHtml ? (
          <WebView
            ref={webViewRef}
            key={`tv-${timeframe}`}
            source={{ html: chartHtml }}
            style={styles.webview}
            scrollEnabled={false}
            javaScriptEnabled
            domStorageEnabled
            originWhitelist={['*']}
            startInLoadingState
            renderLoading={() => (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="small" color="#6366f1" />
                <Text style={styles.loadingText}>Loading chart...</Text>
              </View>
            )}
          />
        ) : (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="small" color="#6366f1" />
            <Text style={styles.loadingText}>Loading chart...</Text>
          </View>
        )}
      </View>
    </View>
  );
}

export default memo(TradingViewChartInner);

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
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
  changeUp: { backgroundColor: 'rgba(34, 197, 94, 0.12)' },
  changeDown: { backgroundColor: 'rgba(239, 68, 68, 0.1)' },
  changeText: { fontSize: 13, fontWeight: '600' },
  changeUpText: { color: '#22c55e' },
  changeDownText: { color: '#ef4444' },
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
  timeframeBtnActive: { backgroundColor: '#6366f1' },
  timeframeBtnText: { fontSize: 13, fontWeight: '600', color: '#6B7280' },
  timeframeBtnTextActive: { color: '#FFFFFF' },
  chartContainer: {
    width: '100%',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#F9FAFB',
    overflow: 'hidden',
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  loadingContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
  },
  loadingText: {
    marginTop: 8,
    fontSize: 12,
    color: '#6B7280',
  },
  emptyText: {
    textAlign: 'center',
    paddingVertical: 32,
    fontSize: 14,
    color: '#6B7280',
  },
});
