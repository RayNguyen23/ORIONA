/**
 * TradingView Lightweight Charts — area chart for price history (admin).
 * Data: array of { price, timestamp }; shows current price, change %, and professional chart.
 */
import React, { useEffect, useRef, useMemo } from "react";
import { createChart, AreaSeries } from "lightweight-charts";
import "./TradingViewChart.css";

function formatPrice(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "0.0000";
  return v.toFixed(4);
}

function toMs(ts) {
  if (ts == null) return 0;
  if (typeof ts === "number") return ts < 1e12 ? ts * 1000 : ts;
  const d = new Date(ts).getTime();
  return Number.isNaN(d) ? 0 : d;
}

export default function TradingViewChart({ data = [], currentPrice, height = 320, className = "" }) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);

  const raw = Array.isArray(data) ? data : [];
  const chartData = useMemo(() => {
    return raw
      .filter((h) => h && Number.isFinite(Number(h.price)) && (h.timestamp != null || h.created_at != null))
      .map((h) => ({
        time: Math.floor(toMs(h.timestamp != null ? h.timestamp : h.created_at) / 1000),
        value: Number(h.price),
      }))
      .sort((a, b) => a.time - b.time);
  }, [raw]);

  const hasData = chartData.length > 0;
  const displayPrice = Number.isFinite(Number(currentPrice)) ? Number(currentPrice) : (chartData.length > 0 ? chartData[chartData.length - 1].value : 0);
  const firstPrice = chartData.length > 0 ? chartData[0].value : displayPrice;
  const lastPrice = chartData.length > 0 ? chartData[chartData.length - 1].value : displayPrice;
  const changePct = firstPrice > 0 ? ((lastPrice - firstPrice) / firstPrice) * 100 : 0;
  const isPositive = lastPrice >= firstPrice;
  const minPrice = chartData.length > 0 ? Math.min(...chartData.map((d) => d.value)) : displayPrice;
  const maxPrice = chartData.length > 0 ? Math.max(...chartData.map((d) => d.value)) : displayPrice;

  const chartKey = hasData ? `${chartData.length}-${chartData[chartData.length - 1]?.time ?? 0}-${height}` : "";

  useEffect(() => {
    if (!containerRef.current || !hasData || !chartKey) return;

    const chart = createChart(containerRef.current, {
      layout: {
        background: { type: "solid", color: "rgba(15, 15, 26, 0.98)" },
        textColor: "rgba(255, 255, 255, 0.7)",
        fontFamily: "-apple-system, BlinkMacSystemFont, sans-serif",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "rgba(255, 255, 255, 0.06)" },
        horzLines: { color: "rgba(255, 255, 255, 0.06)" },
      },
      rightPriceScale: {
        borderColor: "rgba(255, 255, 255, 0.1)",
        scaleMargins: { top: 0.1, bottom: 0.15 },
      },
      timeScale: {
        borderColor: "rgba(255, 255, 255, 0.1)",
        timeVisible: true,
        secondsVisible: false,
      },
      crosshair: {
        vertLine: { color: "#6366f1" },
        horzLine: { color: "#6366f1" },
      },
      width: containerRef.current.clientWidth,
      height: height - 72,
    });

    const lineColor = isPositive ? "#22c55e" : "#ef4444";
    const areaSeries = chart.addSeries(AreaSeries, {
      lineColor,
      topColor: lineColor,
      bottomColor: isPositive ? "rgba(34, 197, 94, 0.1)" : "rgba(239, 68, 68, 0.1)",
      lineWidth: 2,
      crosshairMarkerVisible: true,
      crosshairMarkerRadius: 4,
      crosshairMarkerBorderColor: "#fff",
      crosshairMarkerBackgroundColor: lineColor,
    });

    areaSeries.setData(chartData);
    chart.timeScale().fitContent();

    const handleResize = () => {
      if (containerRef.current && containerRef.current.clientWidth) {
        chart.applyOptions({ width: containerRef.current.clientWidth });
      }
    };
    window.addEventListener("resize", handleResize);
    chartRef.current = chart;

    return () => {
      window.removeEventListener("resize", handleResize);
      chart.remove();
      chartRef.current = null;
    };
  }, [chartKey, isPositive, height]);

  if (!hasData) {
    return (
      <div className={`trading-view-chart-container ${className}`} style={{ minHeight: height }}>
        <div className="trading-view-chart-empty" style={{ height }}>
          No price history available
        </div>
      </div>
    );
  }

  return (
    <div className={`trading-view-chart-container ${className}`} style={{ width: "100%" }}>
      <div className="trading-view-chart-header">
        <div>
          <div className="trading-view-chart-label">Price history</div>
          <div className="trading-view-chart-price-row">
            <span className="trading-view-chart-current">${formatPrice(displayPrice)}</span>
            <span className={`trading-view-chart-change ${isPositive ? "positive" : "negative"}`}>
              {isPositive ? "↑" : "↓"} {Math.abs(changePct).toFixed(2)}%
            </span>
          </div>
        </div>
        <div className="trading-view-chart-range">
          <div className="trading-view-chart-range-label">Range</div>
          <div className="trading-view-chart-range-value">
            ${formatPrice(minPrice)} – ${formatPrice(maxPrice)}
          </div>
        </div>
      </div>
      <div ref={containerRef} className="trading-view-chart-wrap" style={{ height: height - 72 }} />
    </div>
  );
}
