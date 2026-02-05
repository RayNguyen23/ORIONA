/**
 * Price chart like the mobile app: line + area fill (no candles).
 * Data: array of { price, timestamp }; shows current price, change %, range.
 */
import React from "react";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import "./PriceChart.css";

function formatPrice(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "0.0000";
  return v.toFixed(4);
}

export default function PriceChart({ data = [], currentPrice, height = 200, className = "" }) {
  const raw = Array.isArray(data) ? data : [];
  const points = raw
    .filter((h) => h && Number.isFinite(Number(h.price)) && (h.timestamp != null || h.created_at != null))
    .map((h, i) => {
      const ts = h.timestamp != null ? h.timestamp : h.created_at;
      return {
        index: i,
        price: Number(h.price),
        timeLabel: ts ? new Date(ts).toLocaleTimeString(undefined, { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "",
      };
    });

  const hasData = points.length > 0;
  const displayPrice = Number.isFinite(Number(currentPrice)) ? Number(currentPrice) : (points[points.length - 1]?.price ?? 0);
  const firstPrice = points[0]?.price ?? displayPrice;
  const lastPrice = points[points.length - 1]?.price ?? displayPrice;
  const change = lastPrice - firstPrice;
  const changePct = firstPrice > 0 ? (change / firstPrice) * 100 : 0;
  const isPositive = change >= 0;
  const minPrice = hasData ? Math.min(...points.map((p) => p.price)) : displayPrice;
  const maxPrice = hasData ? Math.max(...points.map((p) => p.price)) : displayPrice;

  const strokeColor = isPositive ? "#34C759" : "#FF3B30";
  const fillColor = isPositive ? "rgba(52, 199, 89, 0.2)" : "rgba(255, 59, 48, 0.2)";

  if (!hasData) {
    return (
      <div className={`price-chart-container ${className}`} style={{ minHeight: height }}>
        <div className="price-chart-empty" style={{ height }}>
          No price history available
        </div>
      </div>
    );
  }

  return (
    <div className={`price-chart-container ${className}`} style={{ width: "100%" }}>
      <div className="price-chart-header">
        <div>
          <div className="price-chart-label">Price history</div>
          <div className="price-chart-price-row">
            <span className="price-chart-current">${formatPrice(displayPrice)}</span>
            <span className={`price-chart-change ${isPositive ? "positive" : "negative"}`}>
              {isPositive ? "↑" : "↓"} {Math.abs(changePct).toFixed(2)}%
            </span>
          </div>
        </div>
        <div className="price-chart-range">
          <div className="price-chart-range-label">Range</div>
          <div className="price-chart-range-value">${formatPrice(minPrice)} – ${formatPrice(maxPrice)}</div>
        </div>
      </div>
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={points} margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
          <XAxis
            dataKey="index"
            tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 10 }}
            tickFormatter={(_, i) => (points[i] && points[i].timeLabel) || ""}
            interval="preserveStartEnd"
          />
          <YAxis
            domain={["auto", "auto"]}
            tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 10 }}
            width={48}
            tickFormatter={(v) => "$" + formatPrice(v)}
          />
          <Tooltip
            contentStyle={{ background: "rgba(15,15,26,0.95)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8 }}
            formatter={(value) => ["$" + formatPrice(value), "Price"]}
            labelFormatter={(_, payload) => (payload && payload[0] && payload[0].payload ? payload[0].payload.timeLabel : "")}
          />
          <Area
            type="monotone"
            dataKey="price"
            stroke={strokeColor}
            strokeWidth={2.5}
            fill={fillColor}
            dot={false}
            isAnimationActive={true}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
