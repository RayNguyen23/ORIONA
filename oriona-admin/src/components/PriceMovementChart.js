import React from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Customized,
} from "recharts";

const gridStroke = "rgba(255,255,255,0.06)";
const tooltipStyle = {
  background: "rgba(15,15,26,0.95)",
  border: "1px solid rgba(255,255,255,0.1)",
  borderRadius: 8,
};

function CandlestickLayer(props) {
  const { xAxisMap, yAxisMap, data, offset } = props;
  const xAxis = xAxisMap && Object.values(xAxisMap)[0];
  const yAxis = yAxisMap && Object.values(yAxisMap)[0];
  if (!xAxis || !yAxis || !data || data.length === 0) return null;
  const xScale = xAxis.scale;
  const yScale = yAxis.scale;
  const bandWidth = xScale.bandwidth ? xScale.bandwidth() : Math.max(4, (xScale.range()[1] - xScale.range()[0]) / data.length - 2);
  const bodyW = Math.max(2, bandWidth * 0.7);
  const half = bodyW / 2;

  const candles = data.map((d, i) => {
    const idx = d.index ?? i;
    const xVal = xScale(idx);
    const cx = typeof xVal === "number" && xScale.bandwidth ? xVal + xScale.bandwidth() / 2 : (typeof xVal === "number" ? xVal : xVal);
    const yHigh = yScale(d.high);
    const yLow = yScale(d.low);
    const yOpen = yScale(d.open);
    const yClose = yScale(d.close);
    const isUp = d.close >= d.open;
    const top = Math.min(yOpen, yClose);
    const height = Math.max(1, Math.abs(yClose - yOpen));
    return (
      <g key={d.time ?? i}>
        {/* Wick */}
        <line x1={cx} y1={yHigh} x2={cx} y2={yLow} stroke="rgba(255,255,255,0.6)" strokeWidth={1} />
        {/* Body */}
        <rect
          x={cx - half}
          y={top}
          width={bodyW}
          height={height}
          fill={isUp ? "#22c55e" : "#ef4444"}
          stroke={isUp ? "#16a34a" : "#dc2626"}
          strokeWidth={1}
        />
      </g>
    );
  });

  return (
    <g className="recharts-candlestick-layer">
      {candles}
    </g>
  );
}

function formatMoney(n) {
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 4 }).format(Number(n) || 0);
}

/**
 * OHLC data: [{ time, timeLabel, open, high, low, close, index? }]
 */
export default function PriceMovementChart({ data, title, height = 280, showGrid = true }) {
  const withIndex = (Array.isArray(data) ? data : []).map((d, i) => ({ ...d, index: i }));
  const hasData = withIndex.length > 0;

  return (
    <div className="price-movement-chart">
      {title && <div className="price-movement-chart-title">{title}</div>}
      <ResponsiveContainer width="100%" height={height}>
        {!hasData ? (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", color: "rgba(255,255,255,0.5)" }}>
            No price data
          </div>
        ) : (
          <ComposedChart data={withIndex} margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
            {showGrid && <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />}
            <XAxis
              dataKey="index"
              tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 10 }}
              tickFormatter={(_, i) => (withIndex[i] && withIndex[i].timeLabel) || ""}
              interval="preserveStartEnd"
            />
            <YAxis
              domain={["auto", "auto"]}
              tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 10 }}
              width={48}
              tickFormatter={(v) => "$" + formatMoney(v)}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              labelFormatter={(_, payload) =>
                payload && payload[0] && payload[0].payload
                  ? payload[0].payload.timeLabel + " (" + new Date(payload[0].payload.time).toLocaleString() + ")"
                  : ""
              }
              formatter={(value, name) => ["$" + formatMoney(value), name]}
              content={({ active, payload, label }) => {
                if (!active || !payload || !payload.length) return null;
                const p = payload[0].payload;
                return (
                  <div className="price-movement-tooltip">
                    <div className="price-movement-tooltip-time">{p.timeLabel}</div>
                    <div>O: ${formatMoney(p.open)}</div>
                    <div>H: ${formatMoney(p.high)}</div>
                    <div>L: ${formatMoney(p.low)}</div>
                    <div>C: ${formatMoney(p.close)}</div>
                  </div>
                );
              }}
            />
            <Customized component={CandlestickLayer} />
          </ComposedChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
