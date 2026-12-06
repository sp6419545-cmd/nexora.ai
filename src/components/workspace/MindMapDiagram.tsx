import React, { useMemo, useRef, useState } from 'react';
import { Download, FileDown, ZoomIn, ZoomOut } from 'lucide-react';
import type { MindMapNode } from '../../types';
import { layoutMindMapTree } from '../../utils/workspaceHelpers';
import { buildExportFileName } from '../../utils/chatExportUtils';

interface MindMapDiagramProps {
  root: MindMapNode;
  title?: string;
  onExportPdfWithDiagram?: (image: {
    dataUrlOrBase64: string;
    width: number;
    height: number;
  }) => void;
}

const BRANCH_PALETTE = [
  { fill: '#eff6ff', stroke: '#3b82f6', text: '#1e3a8a', line: '#60a5fa' },
  { fill: '#f5f3ff', stroke: '#8b5cf6', text: '#4c1d95', line: '#a78bfa' },
  { fill: '#ecfeff', stroke: '#06b6d4', text: '#164e63', line: '#22d3ee' },
  { fill: '#ecfdf5', stroke: '#10b981', text: '#065f46', line: '#34d399' },
  { fill: '#fffbeb', stroke: '#f59e0b', text: '#78350f', line: '#fbbf24' },
  { fill: '#fdf2f8', stroke: '#ec4899', text: '#831843', line: '#f472b6' },
  { fill: '#eef2ff', stroke: '#6366f1', text: '#312e81', line: '#818cf8' },
];

function wrapSvgLabel(text: string, maxChars: number, maxLines = 2): string[] {
  const clean = (text || '').trim().replace(/\s+/g, ' ');
  if (!clean) return [''];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const next = current ? `${current} ${w}` : w;
    if (next.length <= maxChars) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = w;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.length > maxChars - 3 ? `${last.slice(0, maxChars - 3)}...` : `${last}...`;
  }
  return lines;
}

export const MindMapDiagram: React.FC<MindMapDiagramProps> = ({
  root,
  title,
  onExportPdfWithDiagram,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [exporting, setExporting] = useState<boolean>(false);

  const layout = useMemo(() => layoutMindMapTree(root), [root]);

  const rasterizeSvg = async (mimeType: 'image/png' | 'image/jpeg'): Promise<{
    dataUrl: string;
    width: number;
    height: number;
  } | null> => {
    const svgEl = svgRef.current;
    if (!svgEl) return null;
    const serializer = new XMLSerializer();
    const rawSvg = serializer.serializeToString(svgEl);
    const svgBlob = new Blob([rawSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed to render mind map SVG'));
        el.src = url;
      });
      const scale = 1.5;
      const w = Math.max(600, Math.round(layout.width * scale));
      const h = Math.max(320, Math.round(layout.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      return {
        dataUrl: canvas.toDataURL(mimeType, 0.92),
        width: w,
        height: h,
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const handleDownloadPng = async () => {
    setExporting(true);
    try {
      const rendered = await rasterizeSvg('image/png');
      if (!rendered) return;
      const a = document.createElement('a');
      a.href = rendered.dataUrl;
      a.download = buildExportFileName(title || root.label, 'md', 'mind-map').replace(/\.md$/, '.png');
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!onExportPdfWithDiagram) return;
    setExporting(true);
    try {
      const rendered = await rasterizeSvg('image/jpeg');
      if (rendered) {
        onExportPdfWithDiagram({
          dataUrlOrBase64: rendered.dataUrl,
          width: rendered.width,
          height: rendered.height,
        });
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-3" data-testid="workspace-mindmap-diagram">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out mind map"
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums px-1">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in mind map"
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="mindmap-download-png-btn"
            disabled={exporting}
            onClick={() => void handleDownloadPng()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 text-xs font-bold hover:bg-sky-100 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PNG</span>
          </button>
          {onExportPdfWithDiagram && (
            <button
              type="button"
              data-testid="mindmap-download-pdf-btn"
              disabled={exporting}
              onClick={() => void handleDownloadPdf()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>
          )}
        </div>
      </div>

      <div className="overflow-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white p-3 shadow-inner">
        <svg
          ref={svgRef}
          xmlns="http://www.w3.org/2000/svg"
          width={Math.round(layout.width * zoom)}
          height={Math.round(layout.height * zoom)}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          className="block select-none"
          role="img"
          aria-label={`Mind map diagram for ${root.label}`}
        >
          <rect x={0} y={0} width={layout.width} height={layout.height} fill="#ffffff" rx={14} />

          {/* Connector Curves */}
          {layout.edges.map((edge, idx) => {
            const palette =
              BRANCH_PALETTE[Math.max(0, edge.branchIndex) % BRANCH_PALETTE.length];
            const midX = (edge.fromX + edge.toX) / 2;
            const d = `M ${edge.fromX} ${edge.fromY} C ${midX} ${edge.fromY}, ${midX} ${edge.toY}, ${edge.toX} ${edge.toY}`;
            return (
              <path
                key={`edge-${idx}`}
                d={d}
                fill="none"
                stroke={palette.line}
                strokeWidth={2.2}
                strokeOpacity={0.85}
              />
            );
          })}

          {/* Non-overlapping Concept Nodes */}
          {layout.nodes.map((node) => {
            const isRoot = node.depth === 0;
            const palette = isRoot
              ? { fill: '#1e1b4b', stroke: '#4f46e5', text: '#ffffff', line: '#4f46e5' }
              : BRANCH_PALETTE[Math.max(0, node.branchIndex) % BRANCH_PALETTE.length];
            const labelLines = wrapSvgLabel(node.label, isRoot ? 22 : 24, 2);
            const summaryLine = node.summary ? wrapSvgLabel(node.summary, 30, 1)[0] : '';

            return (
              <g key={node.id} data-mindmap-node={node.id}>
                <rect
                  x={node.x}
                  y={node.y}
                  width={node.w}
                  height={node.h}
                  rx={isRoot ? 14 : 11}
                  fill={palette.fill}
                  stroke={palette.stroke}
                  strokeWidth={isRoot ? 2.4 : 1.6}
                />
                {labelLines.map((line, lIdx) => {
                  const baseOffset = node.summary && !isRoot ? 18 : labelLines.length > 1 ? 20 : 28;
                  return (
                    <text
                      key={`${node.id}-l-${lIdx}`}
                      x={node.x + 12}
                      y={node.y + baseOffset + lIdx * 14}
                      fill={palette.text}
                      fontSize={isRoot ? 13 : 11.5}
                      fontWeight={isRoot || node.depth === 1 ? '700' : '600'}
                      fontFamily="Inter, system-ui, -apple-system, sans-serif"
                    >
                      {line}
                    </text>
                  );
                })}
                {summaryLine && !isRoot && (
                  <text
                    x={node.x + 12}
                    y={node.y + node.h - 10}
                    fill="#475569"
                    fontSize={9.5}
                    fontFamily="Inter, system-ui, -apple-system, sans-serif"
                  >
                    {summaryLine}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
