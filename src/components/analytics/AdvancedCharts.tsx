import React, { useState } from 'react';
import type { AnalyticsChartDatum, AnalyticsScatterDatum } from '../../utils/analyticsUtils';

const FALLBACK_COLORS = [
  '#4f46e5',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
  '#14b8a6',
  '#f97316',
  '#6366f1',
];

function EmptyChartNotice({ message }: { message: string }) {
  return (
    <div className="h-44 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center p-4 text-center">
      <p className="text-xs text-slate-400 max-w-xs">{message}</p>
    </div>
  );
}

/**
 * 1. 3D-Style Extruded Bar Chart
 */
export const ChartBar3D: React.FC<{
  data: AnalyticsChartDatum[];
  unit?: string;
  emptyMessage?: string;
  allowZeroValues?: boolean;
}> = ({
  data,
  unit = '',
  emptyMessage = 'Complete quizzes or study sessions to populate 3D Bar metrics.',
  allowZeroValues = false,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const hasAny = allowZeroValues ? data.length > 0 : data.some((d) => d.value > 0);
  if (!hasAny) return <EmptyChartNotice message={emptyMessage} />;

  const items = data.slice(0, 9);
  const maxVal = Math.max(10, ...items.map((d) => d.value));
  const width = 460;
  const height = 210;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 26;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const step = plotW / Math.max(1, items.length);
  const barW = Math.min(28, step * 0.56);
  const depthX = 8;
  const depthY = 6;

  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-48 overflow-visible" role="img" aria-label="3D Bar Chart">
        {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
          const y = padTop + plotH * (1 - t);
          return (
            <g key={i}>
              <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeDasharray="3 3" />
              <text x={padLeft - 6} y={y + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
                {Math.round(maxVal * t)}
              </text>
            </g>
          );
        })}

        {items.map((d, idx) => {
          const barH = d.value > 0 ? Math.max(8, (d.value / maxVal) * plotH) : 4;
          const x = padLeft + idx * step + (step - barW) / 2;
          const y = padTop + plotH - barH;
          const fill = d.color || FALLBACK_COLORS[idx % FALLBACK_COLORS.length];
          const isHovered = hoveredIdx === idx;
          return (
            <g
              key={d.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              {/* 3D Side Face */}
              <polygon
                points={`${x + barW},${y} ${x + barW + depthX},${y - depthY} ${x + barW + depthX},${padTop + plotH - depthY} ${x + barW},${padTop + plotH}`}
                fill={fill}
                fillOpacity={0.62}
              />
              {/* 3D Top Cap */}
              <polygon
                points={`${x},${y} ${x + depthX},${y - depthY} ${x + barW + depthX},${y - depthY} ${x + barW},${y}`}
                fill={fill}
                fillOpacity={0.85}
              />
              {/* Front Face */}
              <rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx={3}
                fill={fill}
                fillOpacity={isHovered ? 1 : 0.92}
              />
              <text
                x={x + barW / 2}
                y={y - depthY - 4}
                textAnchor="middle"
                className="fill-slate-700 dark:fill-slate-200 text-[9px] font-bold font-mono"
              >
                {d.value}
                {unit}
              </text>
              <text
                x={x + barW / 2}
                y={height - 12}
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[9px] font-semibold"
              >
                {d.label.slice(0, 6)}
              </text>
            </g>
          );
        })}
      </svg>
      {hoveredIdx !== null && items[hoveredIdx]?.meta && (
        <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 text-center">
          {items[hoveredIdx].meta}
        </p>
      )}
    </div>
  );
};

/**
 * 2. Line Chart
 */
export const ChartLine: React.FC<{
  data: AnalyticsChartDatum[];
  unit?: string;
  emptyMessage?: string;
}> = ({ data, unit = '%', emptyMessage = 'Submit quizzes to see your performance trend line.' }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  if (data.length === 0) return <EmptyChartNotice message={emptyMessage} />;

  const width = 460;
  const height = 200;
  const padLeft = 36;
  const padRight = 20;
  const padTop = 22;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const maxVal = Math.max(100, ...data.map((d) => d.value));

  const points = data.map((d, idx) => {
    const x =
      data.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (data.length - 1)) * plotW;
    const y = padTop + plotH - (d.value / maxVal) * plotH;
    return { x, y, ...d };
  });

  const pathD = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-48 overflow-visible" role="img" aria-label="Line Chart">
        {[0, 25, 50, 75, 100].map((v) => {
          const y = padTop + plotH - (v / maxVal) * plotH;
          return (
            <g key={v}>
              <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeDasharray="3 3" />
              <text x={padLeft - 6} y={y + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
                {v}%
              </text>
            </g>
          );
        })}

        {points.length > 1 && (
          <path d={pathD} fill="none" stroke="#4f46e5" strokeWidth={2.75} strokeLinecap="round" strokeLinejoin="round" />
        )}

        {points.map((p, idx) => (
          <g
            key={p.label + idx}
            onMouseEnter={() => setHoveredIdx(idx)}
            onMouseLeave={() => setHoveredIdx(null)}
            className="cursor-pointer"
          >
            <circle cx={p.x} cy={p.y} r={hoveredIdx === idx ? 6 : 4.5} fill="#4f46e5" stroke="#ffffff" strokeWidth={2} />
            <text x={p.x} y={p.y - 9} textAnchor="middle" className="fill-slate-700 dark:fill-slate-200 text-[9px] font-bold font-mono">
              {p.value}{unit}
            </text>
            <text x={p.x} y={height - 10} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[9px] font-semibold">
              {p.label}
            </text>
          </g>
        ))}
      </svg>
      {hoveredIdx !== null && points[hoveredIdx]?.meta && (
        <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 text-center">
          {points[hoveredIdx].meta}
        </p>
      )}
    </div>
  );
};

/**
 * 3. Scatter Plot
 */
export const ChartScatter: React.FC<{
  data: AnalyticsScatterDatum[];
  xLabel?: string;
  yLabel?: string;
  emptyMessage?: string;
}> = ({
  data,
  xLabel = 'Duration (min)',
  yLabel = 'Score / Mins',
  emptyMessage = 'Attempt quizzes or log study sessions to inspect scatter correlation.',
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  if (data.length === 0) return <EmptyChartNotice message={emptyMessage} />;

  const width = 460;
  const height = 200;
  const padLeft = 40;
  const padRight = 20;
  const padTop = 18;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxX = Math.max(10, ...data.map((d) => d.x));
  const maxY = Math.max(100, ...data.map((d) => d.y));

  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-48 overflow-visible" role="img" aria-label="Scatter Plot">
        {[0, 0.5, 1].map((t, i) => {
          const y = padTop + plotH * (1 - t);
          return (
            <g key={i}>
              <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeDasharray="3 3" />
              <text x={padLeft - 6} y={y + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
                {Math.round(maxY * t)}
              </text>
            </g>
          );
        })}

        <line x1={padLeft} y1={padTop + plotH} x2={width - padRight} y2={padTop + plotH} stroke="currentColor" className="text-slate-300 dark:text-slate-700" />
        <line x1={padLeft} y1={padTop} x2={padLeft} y2={padTop + plotH} stroke="currentColor" className="text-slate-300 dark:text-slate-700" />

        {data.map((pt, idx) => {
          const cx = padLeft + (pt.x / maxX) * plotW;
          const cy = padTop + plotH - (pt.y / maxY) * plotH;
          return (
            <g
              key={idx}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <circle cx={cx} cy={cy} r={hoveredIdx === idx ? 7.5 : 5.5} fill={pt.color} fillOpacity={0.82} stroke="#fff" strokeWidth={1.5} />
            </g>
          );
        })}

        <text x={width / 2} y={height - 6} textAnchor="middle" className="fill-slate-400 text-[9px] font-semibold">
          {xLabel}
        </text>
        <text x={12} y={height / 2} transform={`rotate(-90 12 ${height / 2})`} textAnchor="middle" className="fill-slate-400 text-[9px] font-semibold">
          {yLabel}
        </text>
      </svg>
      {hoveredIdx !== null && data[hoveredIdx] && (
        <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 text-center">
          {data[hoveredIdx].meta}
        </p>
      )}
    </div>
  );
};

/**
 * 4. Radar Chart
 */
export const ChartRadar: React.FC<{
  data: Array<{ label: string; value: number }>;
  emptyMessage?: string;
}> = ({ data, emptyMessage = 'Complete chapters or quizzes across subjects to build your Radar profile.' }) => {
  const safe = data.slice(0, 8);
  const hasAny = safe.some((d) => d.value > 0);
  if (safe.length < 3 || !hasAny) return <EmptyChartNotice message={emptyMessage} />;

  const size = 240;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 78;
  const n = safe.length;

  const coord = (idx: number, ratio: number) => {
    const angle = (Math.PI * 2 * idx) / n - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * radius * ratio,
      y: cy + Math.sin(angle) * radius * ratio,
    };
  };

  const polyPoints = safe
    .map((d, idx) => {
      const r = Math.max(0.08, Math.min(1, d.value / 100));
      const p = coord(idx, r);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[260px] h-52 mx-auto overflow-visible" role="img" aria-label="Radar Chart">
      {[0.25, 0.5, 0.75, 1].map((ring) => (
        <polygon
          key={ring}
          points={safe
            .map((_, idx) => {
              const p = coord(idx, ring);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ')}
          fill="none"
          stroke="currentColor"
          className="text-slate-200 dark:text-slate-800"
        />
      ))}

      {safe.map((d, idx) => {
        const edge = coord(idx, 1);
        const labelPos = coord(idx, 1.22);
        return (
          <g key={d.label}>
            <line x1={cx} y1={cy} x2={edge.x} y2={edge.y} stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
            <text
              x={labelPos.x}
              y={labelPos.y + 3}
              textAnchor="middle"
              className="fill-slate-600 dark:fill-slate-300 text-[9px] font-bold"
            >
              {d.label}
            </text>
          </g>
        );
      })}

      <polygon points={polyPoints} fill="#6366f1" fillOpacity={0.28} stroke="#4f46e5" strokeWidth={2.2} />
      {safe.map((d, idx) => {
        const r = Math.max(0.08, Math.min(1, d.value / 100));
        const p = coord(idx, r);
        return <circle key={d.label + idx} cx={p.x} cy={p.y} r={3.5} fill="#4f46e5" stroke="#fff" strokeWidth={1.2} />;
      })}
    </svg>
  );
};

function describeArcWedge(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const x1 = cx + r * Math.cos(startAngle);
  const y1 = cy + r * Math.sin(startAngle);
  const x2 = cx + r * Math.cos(endAngle);
  const y2 = cy + r * Math.sin(endAngle);
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
}

/**
 * 5. Pie Chart
 */
export const ChartPie: React.FC<{
  data: AnalyticsChartDatum[];
  emptyMessage?: string;
}> = ({ data, emptyMessage = 'Log study sessions or earn subject XP to view distribution.' }) => {
  const valid = data.filter((d) => d.value > 0);
  const total = valid.reduce((s, d) => s + d.value, 0);
  if (total <= 0) return <EmptyChartNotice message={emptyMessage} />;

  let currentAngle = -Math.PI / 2;
  const cx = 76;
  const cy = 76;
  const r = 64;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4">
      <svg viewBox="0 0 152 152" className="w-36 h-36 shrink-0" role="img" aria-label="Pie Chart">
        {valid.length === 1 ? (
          <circle cx={cx} cy={cy} r={r} fill={valid[0].color || FALLBACK_COLORS[0]} />
        ) : (
          valid.map((d, idx) => {
            const sliceAngle = (d.value / total) * Math.PI * 2;
            const path = describeArcWedge(cx, cy, r, currentAngle, currentAngle + sliceAngle);
            currentAngle += sliceAngle;
            return (
              <path
                key={d.label}
                d={path}
                fill={d.color || FALLBACK_COLORS[idx % FALLBACK_COLORS.length]}
                stroke="#ffffff"
                strokeWidth={1.5}
              />
            );
          })
        )}
      </svg>
      <div className="flex-1 w-full space-y-1.5 text-xs">
        {valid.slice(0, 6).map((d, idx) => {
          const pct = Math.round((d.value / total) * 100);
          return (
            <div key={d.label} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: d.color || FALLBACK_COLORS[idx % FALLBACK_COLORS.length] }}
                />
                <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
                  {d.label}
                </span>
              </span>
              <span className="font-mono font-bold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                {pct}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/**
 * 6. Doughnut Chart
 */
export const ChartDoughnut: React.FC<{
  data: AnalyticsChartDatum[];
  centerLabel?: string;
  centerSublabel?: string;
  emptyMessage?: string;
}> = ({
  data,
  centerLabel,
  centerSublabel = 'Total',
  emptyMessage = 'Attempt a quiz to compare correct, incorrect, and skipped questions.',
}) => {
  const valid = data.filter((d) => d.value > 0);
  const total = valid.reduce((s, d) => s + d.value, 0);
  if (total <= 0) return <EmptyChartNotice message={emptyMessage} />;

  const size = 152;
  const cx = size / 2;
  const cy = size / 2;
  const r = 54;
  const circumference = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-3">
      <div className="relative w-32 h-32 shrink-0">
        <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full -rotate-90" role="img" aria-label="Doughnut Chart">
          <circle cx={cx} cy={cy} r={r} fill="none" stroke="currentColor" strokeWidth={18} className="text-slate-100 dark:text-slate-800" />
          {valid.map((d, idx) => {
            const len = (d.value / total) * circumference;
            const dashArray = `${len} ${circumference - len}`;
            const dashOffset = -offset;
            offset += len;
            return (
              <circle
                key={d.label}
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke={d.color || FALLBACK_COLORS[idx % FALLBACK_COLORS.length]}
                strokeWidth={18}
                strokeDasharray={dashArray}
                strokeDashoffset={dashOffset}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-base font-black font-mono text-slate-900 dark:text-white tabular-nums">
            {centerLabel || total}
          </span>
          <span className="text-[9px] font-bold text-slate-400 uppercase">{centerSublabel}</span>
        </div>
      </div>

      <div className="flex-1 w-full min-w-0 space-y-2 text-[11px]">
        {valid.map((d, idx) => {
          const pct = Math.round((d.value / total) * 100);
          return (
            <div key={d.label} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: d.color || FALLBACK_COLORS[idx % FALLBACK_COLORS.length] }}
                />
                <span className="font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                  {d.label}
                </span>
              </span>
              <span className="font-mono font-bold text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                {d.value} ({pct}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/**
 * 7. Area Chart
 */
export const ChartArea: React.FC<{
  data: AnalyticsChartDatum[];
  unit?: string;
  emptyMessage?: string;
}> = ({ data, unit = 'm', emptyMessage = 'Start the Study Time Tracker to map your daily momentum curve.' }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const hasAny = data.some((d) => d.value > 0);
  if (!hasAny) return <EmptyChartNotice message={emptyMessage} />;

  const width = 460;
  const height = 195;
  const padLeft = 34;
  const padRight = 16;
  const padTop = 20;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const maxVal = Math.max(15, ...data.map((d) => d.value));

  const pts = data.map((d, idx) => {
    const x =
      data.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (data.length - 1)) * plotW;
    const y = padTop + plotH - (d.value / maxVal) * plotH;
    return { x, y, ...d };
  });

  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${padTop + plotH} L ${pts[0].x.toFixed(1)} ${padTop + plotH} Z`;

  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-48 overflow-visible" role="img" aria-label="Area Chart">
        <defs>
          <linearGradient id="nexoraAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity={0.45} />
            <stop offset="100%" stopColor="#10b981" stopOpacity={0.02} />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((t, idx) => {
          const y = padTop + plotH * (1 - t);
          return (
            <g key={idx}>
              <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeDasharray="3 3" />
              <text x={padLeft - 6} y={y + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
                {Math.round(maxVal * t)}
              </text>
            </g>
          );
        })}

        {pts.length > 1 && <path d={areaPath} fill="url(#nexoraAreaGrad)" />}
        {pts.length > 1 && <path d={linePath} fill="none" stroke="#10b981" strokeWidth={2.5} strokeLinecap="round" />}

        {pts.map((p, idx) => (
          <g
            key={p.label + idx}
            onMouseEnter={() => setHoveredIdx(idx)}
            onMouseLeave={() => setHoveredIdx(null)}
            className="cursor-pointer"
          >
            <circle cx={p.x} cy={p.y} r={hoveredIdx === idx ? 5.5 : 3.5} fill="#10b981" stroke="#fff" strokeWidth={1.5} />
            <text x={p.x} y={height - 9} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[9px] font-semibold">
              {p.label}
            </text>
          </g>
        ))}
      </svg>
      {hoveredIdx !== null && pts[hoveredIdx]?.meta && (
        <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 text-center">
          {pts[hoveredIdx].meta} ({pts[hoveredIdx].value}{unit})
        </p>
      )}
    </div>
  );
};

/**
 * 8. Progress Rings & Bars Chart
 */
export const ChartProgress: React.FC<{
  data: AnalyticsChartDatum[];
  overallPct: number;
  overallLabel?: string;
}> = ({ data, overallPct, overallLabel = 'Overall Mastery' }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(overallPct)));
  const r = 42;
  const circ = 2 * Math.PI * r;
  const dash = (clamped / 100) * circ;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative w-28 h-28 shrink-0">
        <svg viewBox="0 0 104 104" className="w-full h-full -rotate-90" role="img" aria-label="Progress Ring">
          <circle cx={52} cy={52} r={r} fill="none" stroke="currentColor" strokeWidth={10} className="text-slate-100 dark:text-slate-800" />
          <circle
            cx={52}
            cy={52}
            r={r}
            fill="none"
            stroke="#6366f1"
            strokeWidth={10}
            strokeLinecap="round"
            strokeDasharray={`${dash} ${circ - dash}`}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-black font-mono text-slate-900 dark:text-white tabular-nums">
            {clamped}%
          </span>
          <span className="text-[9px] font-bold text-slate-400 uppercase text-center px-1">
            {overallLabel}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5">
        {data.slice(0, 5).map((item, idx) => (
          <div key={item.label} className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <span className="text-slate-700 dark:text-slate-200 truncate">{item.label}</span>
              <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">{item.value}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${Math.max(item.value > 0 ? 4 : 0, item.value)}%`,
                  backgroundColor: item.color || FALLBACK_COLORS[idx % FALLBACK_COLORS.length],
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
