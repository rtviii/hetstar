import type { ChartData } from "./types";

// A small SVG chart for the figures: dots or lines over two linear axes.

const WIDTH = 340;
const HEIGHT = 230;
const MARGIN = { left: 46, right: 12, top: 10, bottom: 36 };

const hex = (color: number) => `#${color.toString(16).padStart(6, "0")}`;

function extent(values: number[], given?: [number, number]): [number, number] {
  if (given) return given;
  let low = Infinity, high = -Infinity;
  for (const v of values) {
    if (!Number.isFinite(v)) continue;
    if (v < low) low = v;
    if (v > high) high = v;
  }
  if (!(high > low)) return [low - 1, low + 1];
  const pad = (high - low) * 0.06;
  return [low - pad, high + pad];
}

function ticks([low, high]: [number, number], count = 5): number[] {
  const raw = (high - low) / count;
  const magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(low / step) * step; v <= high + 1e-9; v += step) out.push(Number(v.toPrecision(10)));
  return out;
}

const label = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : Number(v.toPrecision(3)).toString());

export default function Chart({ chart }: { chart: ChartData }) {
  const xs = chart.series.flatMap((s) => s.points.map((p) => p[0]));
  const ys = chart.series.flatMap((s) => s.points.map((p) => p[1]));
  const xDomain = extent(xs, chart.xDomain);
  const yDomain = extent(ys, chart.yDomain);
  const innerWidth = WIDTH - MARGIN.left - MARGIN.right;
  const innerHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const x = (v: number) => MARGIN.left + ((v - xDomain[0]) / (xDomain[1] - xDomain[0])) * innerWidth;
  const y = (v: number) => MARGIN.top + innerHeight - ((v - yDomain[0]) / (yDomain[1] - yDomain[0])) * innerHeight;
  const diagonal: [number, number] = [Math.max(xDomain[0], yDomain[0]), Math.min(xDomain[1], yDomain[1])];

  return (
    <div className="docs-chart">
      <div className="docs-chart-title">{chart.title}</div>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={chart.title}>
        {ticks(xDomain).map((t) => (
          <g key={`x${t}`}>
            <line x1={x(t)} x2={x(t)} y1={MARGIN.top} y2={MARGIN.top + innerHeight} className="docs-chart-grid" />
            <text x={x(t)} y={MARGIN.top + innerHeight + 13} textAnchor="middle" className="docs-chart-tick">
              {label(t)}
            </text>
          </g>
        ))}
        {ticks(yDomain).map((t) => (
          <g key={`y${t}`}>
            <line x1={MARGIN.left} x2={MARGIN.left + innerWidth} y1={y(t)} y2={y(t)} className="docs-chart-grid" />
            <text x={MARGIN.left - 5} y={y(t) + 3} textAnchor="end" className="docs-chart-tick">
              {label(t)}
            </text>
          </g>
        ))}
        <rect x={MARGIN.left} y={MARGIN.top} width={innerWidth} height={innerHeight} className="docs-chart-frame" />
        {chart.diagonal && diagonal[1] > diagonal[0] && (
          <line x1={x(diagonal[0])} y1={y(diagonal[0])} x2={x(diagonal[1])} y2={y(diagonal[1])} className="docs-chart-diagonal" />
        )}
        {chart.series.map((series) => (
          <g key={series.label}>
            {chart.kind === "lines" && (
              <polyline
                points={series.points.map((p) => `${x(p[0])},${y(p[1])}`).join(" ")}
                fill="none"
                stroke={hex(series.color)}
                strokeWidth={1.6}
                strokeDasharray={series.dashed ? "4 3" : undefined}
              />
            )}
            {(chart.kind === "scatter" || series.dots) &&
              series.points.map((p, i) => (
                <circle
                  key={i}
                  cx={x(p[0])}
                  cy={y(p[1])}
                  r={chart.kind === "scatter" ? 1.5 : 2.6}
                  fill={hex(series.color)}
                  fillOpacity={chart.kind === "scatter" ? 0.55 : 1}
                />
              ))}
          </g>
        ))}
        <text x={MARGIN.left + innerWidth / 2} y={HEIGHT - 5} textAnchor="middle" className="docs-chart-label">
          {chart.xLabel}
        </text>
        <text transform={`translate(11 ${MARGIN.top + innerHeight / 2}) rotate(-90)`} textAnchor="middle" className="docs-chart-label">
          {chart.yLabel}
        </text>
      </svg>
      <div className="docs-legend">
        {chart.series.map((series) => (
          <span key={series.label}>
            <i className="docs-swatch" style={{ background: hex(series.color) }} />
            {series.label}
          </span>
        ))}
      </div>
    </div>
  );
}
